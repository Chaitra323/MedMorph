
import re
import pandas as pd
from datetime import datetime


# --------------------------------------------------
# 1. SYNTHETIC DATA GENERATION
# --------------------------------------------------

FIRST_NAMES = [
    "Aarav", "Ananya", "Rohan", "Priya", "Arjun",
    "Meera", "Karan", "Sneha", "Rahul", "Diya"
]

LAST_NAMES = [
    "Sharma", "Rao", "Patel", "Kumar", "Reddy",
    "Nair", "Gupta", "Mehta", "Iyer", "Das"
]


def generate_synthetic_value(column_name, original_value, index):

    column = str(column_name).lower()
    value = str(original_value)

    # Email replacement
    if "email" in column or "mail" in column:
        return f"patient{index:04d}@example.test"

    # Phone number replacement
    if any(word in column for word in ["phone", "mobile", "contact"]):
        digits = re.sub(r"\D", "", value)
        length = max(len(digits), 10)
        return "0" * max(0, length - len(str(index))) + str(index)

    # Address replacement
    if "address" in column:
        return f"Synthetic Address {index:04d}"

    # Name replacement
    if "name" in column:
        first = FIRST_NAMES[index % len(FIRST_NAMES)]
        last = LAST_NAMES[index % len(LAST_NAMES)]
        return f"{first} {last}"

    # Generic direct identifier replacement
    return f"SYNTHETIC-ID-{index:04d}"


# --------------------------------------------------
# 2. QUASI-IDENTIFIER MORPHING
# --------------------------------------------------

def morph_quasi_identifier(column_name, original_value, index):

    column = str(column_name).lower()

    if pd.isna(original_value):
        return original_value

    # Age generalization
    if "age" in column:
        try:
            age = int(float(original_value))
            lower = (age // 10) * 10
            return f"{lower}-{lower + 9}"
        except (ValueError, TypeError):
            return f"Age Group {index:03d}"

    # Date of birth generalization
    if any(word in column for word in ["dob", "birth", "date"]):
        try:
            date = pd.to_datetime(original_value)
            return date.strftime("%Y-%m")
        except (ValueError, TypeError):
            return f"Generalized-Date-{index:03d}"

    # City and location generalization
    if any(word in column for word in ["city", "postal", "zip"]):
        return f"Region-{index:03d}"

    # Gender and other quasi-identifiers
    if "gender" in column:
        return f"Category-{index % 3 + 1}"

    return f"Generalized-{index:04d}"


# --------------------------------------------------
# 3. LINKING KEY MORPHING
# --------------------------------------------------

def morph_linking_key(column_name, index):

    column = str(column_name).lower()

    prefix = re.sub(r"[^A-Z]", "", column.upper())[:4]

    if not prefix:
        prefix = "LINK"

    return f"{prefix}-{index:06d}"


# --------------------------------------------------
# 4. SENSITIVE CLINICAL DATA MORPHING
# --------------------------------------------------

def morph_clinical_data(column_name, original_value, index):

    column = str(column_name).lower()

    if pd.isna(original_value):
        return original_value

    # Generate synthetic test values for clinical attributes.
    # These are NOT medically equivalent replacements.

    if "blood_group" in column or "blood group" in column:
        return f"TEST-BLOOD-{index:03d}"

    if "blood_pressure" in column or "pressure" in column:
        return f"TEST-BP-{index:03d}"

    if "glucose" in column or "sugar" in column:
        return f"TEST-GLUCOSE-{index:03d}"

    if "diagnosis" in column or "disease" in column:
        return f"SYNTHETIC-DIAGNOSIS-{index:03d}"

    if "medication" in column or "prescription" in column:
        return f"SYNTHETIC-MEDICATION-{index:03d}"

    if "allergy" in column:
        return f"SYNTHETIC-ALLERGY-{index:03d}"

    if "symptom" in column:
        return f"SYNTHETIC-SYMPTOM-{index:03d}"

    return f"SYNTHETIC-CLINICAL-{index:04d}"


# --------------------------------------------------
# 5. MAIN DATA MORPHING FUNCTION
# --------------------------------------------------

def morph_dataset(dataframe, classification_results):

    morphed_df = dataframe.copy()

    summary = []

    for result in classification_results:

        column = result["column_name"]
        category = result["category"]

        if column not in morphed_df.columns:
            continue

        original_values = morphed_df[column]

        # Preserve missing values and consistent replacements
        # for repeated values within each column.
        value_mapping = {}
        counter = 1

        def transform(value):

            nonlocal counter

            if pd.isna(value):
                return value

            key = str(value)

            if key in value_mapping:
                return value_mapping[key]

            if category == "Direct Identifier":

                new_value = generate_synthetic_value(
                    column, value, counter
                )

            elif category == "Quasi-Identifier":

                new_value = morph_quasi_identifier(
                    column, value, counter
                )

            elif category == "Linking Key":

                new_value = morph_linking_key(
                    column, counter
                )

            elif category == "Sensitive Clinical Attribute":

                new_value = morph_clinical_data(
                    column, value, counter
                )

            else:
                # Retain Non-sensitive and Needs Review columns
                new_value = value

            value_mapping[key] = new_value
            counter += 1

            return new_value

        morphed_df[column] = original_values.apply(transform)

        summary.append({
            "column_name": column,
            "category": category,
            "action": (
                "Retained"
                if category in ["Non-sensitive Attribute", "Needs Review"]
                else "Morphed"
            ),
            "unique_values_transformed": len(value_mapping)
        })

    return morphed_df, summary
