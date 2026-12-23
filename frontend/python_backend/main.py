
import io
import re
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from classifier import load_saved_model, classify_dataset
from morphing import morph_dataset


# --------------------------------------------------
# 1. CREATE FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="MedMorph API",
    description="Medical Dataset Classification and Data Morphing API",
    version="2.0"
)


# --------------------------------------------------
# 2. CORS CONFIGURATION
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://meddmorph.netlify.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# 3. LOAD TRAINED ML MODEL
# --------------------------------------------------

try:
    model = load_saved_model()
    print("MedMorph ML model loaded successfully!")

except Exception as error:
    model = None
    print("Model loading failed:", error)


# --------------------------------------------------
# 4. COMMON DATASET READING FUNCTION
# --------------------------------------------------

async def read_dataset(file):

    extension = Path(file.filename or "").suffix.lower()

    if extension not in [".csv", ".xlsx"]:
        raise HTTPException(
            status_code=400,
            detail="Only CSV and XLSX files are supported."
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty."
        )

    try:
        if extension == ".csv":
            df = pd.read_csv(io.BytesIO(content))
        else:
            df = pd.read_excel(io.BytesIO(content))

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Unable to read the uploaded dataset."
        )

    if df.empty or len(df.columns) == 0:
        raise HTTPException(
            status_code=400,
            detail="The uploaded dataset has no usable data."
        )

    return df, extension


# --------------------------------------------------
# 5. TEST API ENDPOINT
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "message": "MedMorph API is running!",
        "model_loaded": model is not None,
        "modules": [
            "Medical Dataset Classification",
            "Data Morphing",
            "Duplicate Dataset Generation"
        ]
    }


# --------------------------------------------------
# 6. DATASET CLASSIFICATION ENDPOINT
# --------------------------------------------------

@app.post("/classify")
async def classify_file(file: UploadFile = File(...)):

    if model is None:
        raise HTTPException(
            status_code=500,
            detail="ML model is not loaded. Check the saved model file."
        )

    df, extension = await read_dataset(file)

    try:
        results = classify_dataset(model, df)

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Classification failed: {str(error)}"
        )

    return {
        "filename": file.filename,
        "total_records": len(df),
        "total_columns": len(df.columns),
        "results": results
    }


# --------------------------------------------------
# 7. DATA MORPHING AND DUPLICATE DATASET ENDPOINT
# --------------------------------------------------

@app.post("/morph")
async def morph_file(file: UploadFile = File(...)):

    if model is None:
        raise HTTPException(
            status_code=500,
            detail="ML model is not loaded."
        )

    # Read uploaded dataset
    df, extension = await read_dataset(file)

    try:

        # Step 1: Classify dataset columns
        classification_results = classify_dataset(model, df)

        # Step 2: Apply data morphing
        morphed_df, morphing_summary = morph_dataset(
            df,
            classification_results
        )

        # Step 3: Prepare output filename
        original_name = Path(file.filename or "medical_dataset").stem

        safe_name = re.sub(
            r"[^A-Za-z0-9_-]",
            "_",
            original_name
        )

        output_filename = f"morphed_{safe_name}{extension}"

        # Step 4: Generate duplicate dataset
        output = io.BytesIO()

        if extension == ".csv":

            morphed_df.to_csv(
                output,
                index=False
            )

            media_type = "text/csv"

        else:

            morphed_df.to_excel(
                output,
                index=False,
                engine="openpyxl"
            )

            media_type = (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            )

        output.seek(0)

        print("\n========== DATA MORPHING COMPLETED ==========")
        print("Original records:", len(df))
        print("Generated records:", len(morphed_df))
        print("Total columns:", len(morphed_df.columns))
        print("Output file:", output_filename)

        for item in morphing_summary:
            print(item)

        # Step 5: Return downloadable dataset
        return StreamingResponse(
            output,
            media_type=media_type,
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{output_filename}"'
                ),
                "X-Total-Records": str(len(morphed_df)),
                "X-Total-Columns": str(len(morphed_df.columns))
            }
        )

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Data morphing failed: {str(error)}"
        )
