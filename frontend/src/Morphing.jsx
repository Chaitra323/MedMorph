
import React, { useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  Upload,
  FileSpreadsheet,
  Download,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

import "./index.css";

const API_URL = "https://medmorph.onrender.com/morph";

function Morphing() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [originalPreview, setOriginalPreview] = useState([]);
  const [morphedPreview, setMorphedPreview] = useState([]);

  const [generatedBlob, setGeneratedBlob] = useState(null);
  const [downloadName, setDownloadName] = useState("morphed_dataset.csv");

  const [totalRecords, setTotalRecords] = useState(0);
  const [totalColumns, setTotalColumns] = useState(0);

  // Parse CSV and Excel files
  const parseFile = async (selectedFile) => {
    const extension = selectedFile.name.split(".").pop().toLowerCase();

    if (extension === "csv") {
      return new Promise((resolve, reject) => {
        Papa.parse(selectedFile, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            if (results.errors.length > 0) {
              console.warn("CSV parsing warnings:", results.errors);
            }
            resolve(results.data);
          },
          error: reject,
        });
      });
    }

    if (extension === "xlsx" || extension === "xls") {
      const buffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      return XLSX.utils.sheet_to_json(worksheet, {
        defval: "",
      });
    }

    throw new Error("Please upload a CSV or Excel file.");
  };

  // Handle file selection
  const handleFileChange = async (event) => {
    const selectedFile = event.target.files[0];

    if (!selectedFile) return;

    setError("");
    setSuccess("");
    setFile(null);
    setGeneratedBlob(null);
    setMorphedPreview([]);
    setOriginalPreview([]);

    try {
      const data = await parseFile(selectedFile);

      if (!data || data.length === 0) {
        throw new Error("The uploaded file is empty.");
      }

      setFile(selectedFile);
      setOriginalPreview(data.slice(0, 10));
    } catch (err) {
      setError(err.message || "Unable to read the uploaded file.");
    }
  };

  // Morph dataset
  const handleMorph = async () => {
    if (!file) {
      setError("Please upload a dataset first.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    setGeneratedBlob(null);
    setMorphedPreview([]);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(API_URL, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Dataset morphing failed.");
      }

      const blob = await response.blob();

      if (!blob || blob.size === 0) {
        throw new Error("The server returned an empty file.");
      }

      // Determine filename
      const disposition = response.headers.get("Content-Disposition");

      let filename = file.name.replace(
        /\.(csv|xlsx|xls)$/i,
        "_morphed.csv"
      );

      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/i);
        if (match && match[1]) {
          filename = match[1];
        }
      }

      // Save generated file
      setDownloadName(filename);
      setGeneratedBlob(blob);

      // Read statistics
      setTotalRecords(
        Number(response.headers.get("X-Total-Records")) || 0
      );

      setTotalColumns(
        Number(response.headers.get("X-Total-Columns")) || 0
      );

      // Parse generated file for preview
      const generatedFile = new File([blob], filename, {
        type: blob.type,
      });

      const data = await parseFile(generatedFile);

      setMorphedPreview(data.slice(0, 10));

      setSuccess("Dataset successfully morphed! Your file is ready to download.");
    } catch (err) {
      setGeneratedBlob(null);
      setError(err.message || "Something went wrong during morphing.");
    } finally {
      setLoading(false);
    }
  };

  // Download generated dataset
  const handleDownload = () => {
    if (!generatedBlob) {
      setError("No morphed dataset available.");
      return;
    }

    try {
      const url = window.URL.createObjectURL(generatedBlob);

      const link = document.createElement("a");
      link.href = url;
      link.download = downloadName;
      link.style.display = "none";

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Revoke URL after browser starts downloading
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);
    } catch (err) {
      setError("Unable to download the generated dataset.");
    }
  };

  // Preview table
  const renderPreviewTable = (data) => {
    if (!data || data.length === 0) {
      return (
        <div className="empty-state">
          No preview data available.
        </div>
      );
    }

    const columns = Object.keys(data[0]);

    return (
      <div className="table-container" style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            minWidth: "600px",
          }}
        >
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  style={{
                    padding: "12px",
                    textAlign: "left",
                    whiteSpace: "nowrap",
                  }}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {data.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((column, colIndex) => (
                  <td
                    key={colIndex}
                    style={{
                      padding: "12px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {String(row[column] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="page-container">

      {/* Page Heading */}
      <div className="page-heading">
        <div>
          <h1>Data Morphing</h1>
          <p>
            Transform medical datasets into synthetic datasets
            for secure software testing.
          </p>
        </div>
      </div>

      {/* Upload Section */}
      <div className="panel">
        <div className="panel-header">
          <h2>
            <Upload size={20} style={{ marginRight: "8px" }} />
            Upload Medical Dataset
          </h2>
        </div>

        <div style={{ padding: "20px" }}>
          <label
            htmlFor="morph-file"
            style={{
              display: "block",
              padding: "30px",
              border: "2px dashed #94a3b8",
              borderRadius: "10px",
              textAlign: "center",
              cursor: "pointer",
            }}
          >
            <FileSpreadsheet
              size={38}
              style={{ marginBottom: "10px" }}
            />

            <p style={{ fontWeight: "600" }}>
              Click to upload your dataset
            </p>

            <p style={{ fontSize: "13px", color: "#64748b" }}>
              Supported formats: CSV, XLSX, XLS
            </p>

            <input
              id="morph-file"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
          </label>

          {file && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginTop: "15px",
              }}
            >
              <FileSpreadsheet size={20} />
              <span style={{ fontWeight: "600" }}>
                {file.name}
              </span>
              <CheckCircle color="green" size={18} />
            </div>
          )}

          <div style={{ marginTop: "20px" }}>
            <button
              type="button"
              onClick={handleMorph}
              disabled={!file || loading}
              style={{
                backgroundColor: "#2563eb",
                color: "#ffffff",
                padding: "12px 24px",
                border: "none",
                borderRadius: "8px",
                cursor: !file || loading ? "not-allowed" : "pointer",
                opacity: !file || loading ? 0.6 : 1,
                fontSize: "15px",
                fontWeight: "600",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {loading ? (
                <>
                  <RefreshCw size={18} className="spin" />
                  Morphing Dataset...
                </>
              ) : (
                <>
                  Morph Dataset
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>

          {error && (
            <div
              style={{
                color: "#dc2626",
                marginTop: "15px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <AlertCircle size={18} />
              {error}
            </div>
          )}

          {success && (
            <div
              style={{
                color: "#16a34a",
                marginTop: "15px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <CheckCircle size={18} />
              {success}
            </div>
          )}
        </div>
      </div>

      {/* Original Dataset Preview */}
      {originalPreview.length > 0 && (
        <div className="panel" style={{ marginTop: "25px" }}>
          <div className="panel-header">
            <h2>Original Dataset Preview</h2>
          </div>

          {renderPreviewTable(originalPreview)}

          <p style={{
            padding: "12px 20px",
            fontSize: "13px",
            color: "#64748b",
          }}>
            Showing first 10 records.
          </p>
        </div>
      )}

      {/* Morphing Results */}
      {generatedBlob && (
        <div style={{ marginTop: "25px" }}>

          {/* Statistics */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon blue">
                <FileSpreadsheet size={22} />
              </div>
              <div>
                <h3>{totalRecords.toLocaleString()}</h3>
                <p>Total Records</p>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon green">
                <CheckCircle size={22} />
              </div>
              <div>
                <h3>{totalColumns.toLocaleString()}</h3>
                <p>Total Columns</p>
              </div>
            </div>
          </div>

          {/* Separate Download Section */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "15px",
              padding: "22px",
              marginTop: "25px",
              marginBottom: "20px",
              backgroundColor: "#eff6ff",
              border: "2px solid #2563eb",
              borderRadius: "12px",
              position: "relative",
              zIndex: 10,
            }}
          >
            <div>
              <h3 style={{
                margin: "0 0 6px 0",
                color: "#1e40af",
              }}>
                <CheckCircle
                  size={19}
                  style={{ verticalAlign: "middle", marginRight: "7px" }}
                />
                Dataset Ready!
              </h3>

              <p style={{
                margin: 0,
                color: "#475569",
                fontSize: "13px",
              }}>
                Your synthetic dataset has been generated successfully.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              style={{
                all: "unset",
                boxSizing: "border-box",
                display: "inline-flex",
                visibility: "visible",
                opacity: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                backgroundColor: "#2563eb",
                color: "#ffffff",
                padding: "14px 24px",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "15px",
                fontWeight: "700",
                minHeight: "48px",
                position: "relative",
                zIndex: 20,
              }}
            >
              <Download size={20} />
              Download Morphed Dataset
            </button>
          </div>

          {/* Morphed Dataset Preview */}
          <div className="panel">
            <div className="panel-header">
              <h2>
                <CheckCircle
                  color="#16a34a"
                  size={20}
                  style={{
                    marginRight: "8px",
                    verticalAlign: "middle",
                  }}
                />
                Morphed Dataset Preview
              </h2>
            </div>

            {renderPreviewTable(morphedPreview)}

            <p style={{
              padding: "12px 20px",
              fontSize: "13px",
              color: "#64748b",
            }}>
              Showing first 10 morphed records.
            </p>
          </div>
        </div>
      )}

      {/* Information */}
      <div
        className="classification-note"
        style={{ marginTop: "25px" }}
      >
        <strong>Note:</strong> The generated dataset contains synthetic
        values intended for software testing. It is not intended
        for clinical use.
      </div>

    </div>
  );
}

export default Morphing;
