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

const API_URL = "https://medmorph.onrender.com/morph";

function Morphing() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [originalPreview, setOriginalPreview] = useState(null);
  const [morphedPreview, setMorphedPreview] = useState(null);

  const [generatedBlob, setGeneratedBlob] = useState(null);
  const [downloadName, setDownloadName] = useState("");

  const [totalRecords, setTotalRecords] = useState(0);
  const [totalColumns, setTotalColumns] = useState(0);

  const previewLimit = 10;

  // Parse CSV or Excel files for preview
  const parseFile = async (inputFile) => {
    const extension = inputFile.name.split(".").pop().toLowerCase();

    if (extension === "csv") {
      const text = await inputFile.text();

      return new Promise((resolve, reject) => {
        Papa.parse(text, {
          header: true,
          skipEmptyLines: true,
          complete: (result) => {
            const columns = result.meta.fields || [];
            resolve({
              columns,
              rows: result.data.slice(0, previewLimit),
              totalRows: result.data.length,
            });
          },
          error: reject,
        });
      });
    }

    if (extension === "xlsx" || extension === "xls") {
      const buffer = await inputFile.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      const data = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: "",
      });

      const columns = (data[0] || []).map((value) => String(value));

      return {
        columns,
        rows: data.slice(1, previewLimit + 1).map((row) => {
          const record = {};

          columns.forEach((column, index) => {
            record[column] = row[index] ?? "";
          });

          return record;
        }),
        totalRows: Math.max(data.length - 1, 0),
      };
    }

    throw new Error("Please upload a CSV or Excel file.");
  };

  // Handle file selection
  const handleFileChange = async (event) => {
    const selectedFile = event.target.files[0];

    if (!selectedFile) return;

    setError("");
    setSuccess("");
    setGeneratedBlob(null);
    setMorphedPreview(null);
    setOriginalPreview(null);
    setTotalRecords(0);
    setTotalColumns(0);

    const extension = selectedFile.name.split(".").pop().toLowerCase();

    if (!["csv", "xlsx", "xls"].includes(extension)) {
      setError("Unsupported file format. Please upload CSV or Excel.");
      setFile(null);
      return;
    }

    try {
      setFile(selectedFile);

      const preview = await parseFile(selectedFile);
      setOriginalPreview(preview);
    } catch (err) {
      setFile(null);
      setError("Unable to read the selected file. Please check the file format.");
    }
  };

  // Generate morphed dataset
  const handleMorph = async () => {
    if (!file) {
      setError("Please select a dataset first.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    setMorphedPreview(null);
    setGeneratedBlob(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(API_URL, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Dataset morphing failed.");
      }

      const blob = await response.blob();

      const contentDisposition = response.headers.get(
        "Content-Disposition"
      );

      let filename = `morphed_${file.name}`;

      if (contentDisposition) {
        const match = contentDisposition.match(
          /filename="?([^"]+)"?/i
        );

        if (match && match[1]) {
          filename = match[1];
        }
      }

      // Parse generated dataset for preview
      const previewFile = new File([blob], filename, {
        type: blob.type,
      });

      const preview = await parseFile(previewFile);

      setGeneratedBlob(blob);
      setDownloadName(filename);
      setMorphedPreview(preview);

      setTotalRecords(
        Number(response.headers.get("X-Total-Records")) ||
          preview.totalRows
      );

      setTotalColumns(
        Number(response.headers.get("X-Total-Columns")) ||
          preview.columns.length
      );

      setSuccess("Dataset successfully morphed!");
    } catch (err) {
      console.error("Morphing error:", err);
      setError(
        err.message || "Something went wrong while morphing the dataset."
      );
    } finally {
      setLoading(false);
    }
  };

  // Download generated dataset
  const handleDownload = () => {
    if (!generatedBlob) return;

    const url = window.URL.createObjectURL(generatedBlob);
    const link = document.createElement("a");

    link.href = url;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.URL.revokeObjectURL(url);
  };

  // Preview table
  const renderPreviewTable = (preview) => {
    if (!preview || !preview.columns.length) {
      return <p>No preview available.</p>;
    }

    return (
      <>
        <div style={styles.tableContainer}>
          <table style={styles.table}>
            <thead>
              <tr>
                {preview.columns.map((column, index) => (
                  <th key={index} style={styles.th}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {preview.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {preview.columns.map((column, columnIndex) => (
                    <td key={columnIndex} style={styles.td}>
                      {String(row[column] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p style={styles.previewNote}>
          Showing {preview.rows.length} of {preview.totalRows} records
        </p>
      </>
    );
  };

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <h1 style={styles.heading}>Medical Data Morphing</h1>

        <p style={styles.subtitle}>
          Transform medical datasets into synthetic datasets for secure
          software testing.
        </p>
      </div>

      {/* Upload Section */}
      <div style={styles.uploadCard}>
        <div style={styles.uploadIcon}>
          <Upload size={30} />
        </div>

        <h2 style={styles.sectionHeading}>Upload Medical Dataset</h2>

        <p style={styles.description}>
          Select a CSV or Excel dataset to identify and morph its data.
        </p>

        <label style={styles.fileLabel}>
          <FileSpreadsheet size={18} />
          Choose Dataset

          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />
        </label>

        {file && (
          <div style={styles.fileInfo}>
            <CheckCircle size={17} color="#16a34a" />
            <span>{file.name}</span>
          </div>
        )}

        <button
          onClick={handleMorph}
          disabled={!file || loading}
          style={{
            ...styles.morphButton,
            opacity: !file || loading ? 0.6 : 1,
            cursor: !file || loading ? "not-allowed" : "pointer",
          }}
        >
          {loading ? (
            <>
              <RefreshCw size={18} />
              Processing Dataset...
            </>
          ) : (
            <>
              Start Data Morphing
              <ArrowRight size={18} />
            </>
          )}
        </button>

        {error && (
          <div style={styles.error}>
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {success && (
          <div style={styles.success}>
            <CheckCircle size={18} />
            {success}
          </div>
        )}
      </div>

      {/* Results Section */}
      {morphedPreview && (
        <div style={styles.resultsSection}>
          <h2 style={styles.resultsHeading}>Morphing Results</h2>

          {/* Statistics */}
          <div style={styles.statsGrid}>
            <div style={styles.statCard}>
              <span style={styles.statNumber}>
                {totalRecords.toLocaleString()}
              </span>
              <span style={styles.statLabel}>Total Records</span>
            </div>

            <div style={styles.statCard}>
              <span style={styles.statNumber}>
                {totalColumns.toLocaleString()}
              </span>
              <span style={styles.statLabel}>Total Columns</span>
            </div>

            <div style={styles.statCard}>
              <span style={styles.statNumber}>2</span>
              <span style={styles.statLabel}>Dataset Versions</span>
            </div>
          </div>

          {/* Original and Morphed Dataset */}
          <div style={styles.comparisonGrid}>
            <div style={styles.previewCard}>
              <div style={styles.previewHeader}>
                <h3>Original Dataset</h3>
                <span style={styles.originalBadge}>Original</span>
              </div>

              <p style={styles.fileName}>
                {file?.name}
              </p>

              {renderPreviewTable(originalPreview)}
            </div>

            <div style={styles.previewCard}>
              <div style={styles.previewHeader}>
                <h3>Morphed Dataset</h3>
                <span style={styles.morphedBadge}>Synthetic</span>
              </div>

              <p style={styles.fileName}>
                {downloadName}
              </p>

              {renderPreviewTable(morphedPreview)}
            </div>
          </div>

          {/* Download */}
          <div style={styles.downloadSection}>
            <CheckCircle size={22} color="#16a34a" />

            <div style={{ flex: 1 }}>
              <h3 style={{ margin: "0 0 5px" }}>
                Synthetic Dataset Created
              </h3>

              <p style={{ margin: 0, color: "#64748b" }}>
                Your morphed dataset is ready to download.
              </p>
            </div>

            <button
              onClick={handleDownload}
              style={styles.downloadButton}
            >
              <Download size={18} />
              Download Dataset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Component styles
const styles = {
  page: {
    width: "100%",
    maxWidth: "1400px",
    margin: "0 auto",
    padding: "30px 20px",
    boxSizing: "border-box",
    color: "#1e293b",
  },

  header: {
    marginBottom: "30px",
  },

  heading: {
    fontSize: "30px",
    fontWeight: "700",
    marginBottom: "8px",
  },

  subtitle: {
    color: "#64748b",
    fontSize: "15px",
  },

  uploadCard: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    padding: "30px",
    textAlign: "center",
    maxWidth: "650px",
    margin: "0 auto 35px",
    boxShadow: "0 4px 15px rgba(0,0,0,0.04)",
  },

  uploadIcon: {
    display: "inline-flex",
    padding: "15px",
    borderRadius: "50%",
    background: "#eff6ff",
    color: "#2563eb",
    marginBottom: "12px",
  },

  sectionHeading: {
    fontSize: "21px",
    margin: "5px 0",
  },

  description: {
    color: "#64748b",
    fontSize: "14px",
    marginBottom: "22px",
  },

  fileLabel: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "9px",
    padding: "12px 22px",
    border: "1px solid #2563eb",
    borderRadius: "8px",
    color: "#2563eb",
    fontWeight: "600",
    cursor: "pointer",
  },

  fileInfo: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    marginTop: "15px",
    fontSize: "14px",
    overflowWrap: "anywhere",
  },

  morphButton: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    width: "100%",
    padding: "13px",
    marginTop: "22px",
    background: "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "8px",
    fontSize: "15px",
    fontWeight: "600",
  },

  error: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    color: "#dc2626",
    background: "#fef2f2",
    padding: "12px",
    borderRadius: "8px",
    marginTop: "18px",
    fontSize: "14px",
  },

  success: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    color: "#15803d",
    background: "#f0fdf4",
    padding: "12px",
    borderRadius: "8px",
    marginTop: "18px",
    fontSize: "14px",
  },

  resultsSection: {
    marginTop: "35px",
  },

  resultsHeading: {
    fontSize: "24px",
    marginBottom: "20px",
  },

  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "15px",
    marginBottom: "25px",
  },

  statCard: {
    display: "flex",
    flexDirection: "column",
    gap: "7px",
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "10px",
    padding: "20px",
  },

  statNumber: {
    fontSize: "25px",
    fontWeight: "700",
    color: "#2563eb",
  },

  statLabel: {
    color: "#64748b",
    fontSize: "13px",
  },

  comparisonGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))",
    gap: "20px",
    alignItems: "start",
  },

  previewCard: {
    minWidth: 0,
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    padding: "18px",
    boxShadow: "0 3px 12px rgba(0,0,0,0.03)",
  },

  previewHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    flexWrap: "wrap",
  },

  originalBadge: {
    background: "#f1f5f9",
    color: "#475569",
    padding: "5px 10px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "600",
  },

  morphedBadge: {
    background: "#dcfce7",
    color: "#15803d",
    padding: "5px 10px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "600",
  },

  fileName: {
    color: "#64748b",
    fontSize: "12px",
    margin: "8px 0 15px",
    overflowWrap: "anywhere",
  },

  tableContainer: {
    width: "100%",
    overflowX: "auto",
    border: "1px solid #e2e8f0",
    borderRadius: "7px",
  },

  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "12px",
    textAlign: "left",
  },

  th: {
    background: "#f1f5f9",
    padding: "11px",
    borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
  },

  td: {
    padding: "10px",
    borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
    maxWidth: "220px",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },

  previewNote: {
    color: "#64748b",
    fontSize: "12px",
    marginTop: "10px",
  },

  downloadSection: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "15px",
    background: "#ffffff",
    border: "1px solid #bbf7d0",
    borderRadius: "12px",
    padding: "20px",
    marginTop: "25px",
  },

  downloadButton: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "9px",
    background: "#16a34a",
    color: "#ffffff",
    padding: "12px 18px",
    border: "none",
    borderRadius: "8px",
    fontWeight: "600",
    cursor: "pointer",
  },
};

export default Morphing;