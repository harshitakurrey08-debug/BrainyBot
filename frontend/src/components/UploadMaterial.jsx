import { Button } from "./ui/Button";
import { Paperclip, Upload } from "lucide-react";

import { useState } from "react";
import api from "../api/axios";

function UploadMaterial({ onUploadSuccess, loading, setLoading, disabled }) {
  const [file, setFile] = useState(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleUpload = async () => {
    if (!file) {
      setError("Please select a PDF or TXT file.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post(
        "/files/upload",
        formData
      );

      setMessage(`Successfully uploaded: ${response.data.filename}`);

      if (onUploadSuccess) {
        onUploadSuccess(response.data.text);
      }

    } catch (err) {
      setError(
        err.response?.data?.error ||
        "File upload failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-w-0 text-xs grid gap-2">
      <div className="flex flex-wrap gap-2">
        <label className="flex flex-1 min-w-32 min-h-10 items-center gap-2 rounded-(--bb-radius-sm) border border-dashed border-(--bb-border-strong) bg-(--bb-surface-subtle) px-3 py-2 cursor-pointer focus-within:ring-2 focus-within:ring-accent has-disabled:opacity-55">
          <input aria-label="Choose PDF or TXT" className="sr-only"
            type="file" accept=".pdf,.txt,application/pdf,text/plain" disabled={loading || disabled}
            onChange={e => {
              setFile(e.target.files[0] || null);
              setError("");
              setMessage("");
            }} />
          <Paperclip size={16} className="text-accent shrink-0" />
          <span className="font-medium">Choose PDF or TXT</span>
        </label>
        <Button variant="outline" className="max-sm:w-full" disabled={!file || disabled} loading={loading} onClick={handleUpload}>
          <Upload size={16} /> Upload material
        </Button>
      </div>
      {file && !message && !error && <p role="status" className="text-muted wrap-anywhere">
        {file.name} · {Math.ceil(file.size / 1024)} KB
      </p>}
      {message && <p role="status" className="wrap-anywhere text-(--bb-success)">{message}</p>}
      {error && <p role="alert" className="text-(--bb-error) wrap-anywhere">{error}</p>}
    </div>
  );
}

export default UploadMaterial;
