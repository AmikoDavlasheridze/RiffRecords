import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { adminApi } from "../api/client";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";
import { formatDuration, isSafeHttpUrl, parseDurationInput } from "../utils/format";

export function VinylModal() {
  const { vinylModal, closeVinylModal, bands, refreshAllData } = useAdmin();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const sortedBands = useMemo(
    () => [...bands].sort((a, b) => a.bandName.localeCompare(b.bandName)),
    [bands]
  );

  const [bandId, setBandId] = useState("");
  const [albumTitle, setAlbumTitle] = useState("");
  const [price, setPrice] = useState("");
  const [releaseYear, setReleaseYear] = useState("");
  const [label, setLabel] = useState("");
  const [runtime, setRuntime] = useState("");
  const [initialStock, setInitialStock] = useState("10");
  const [image, setImage] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!vinylModal.open) return;
    const v = vinylModal.vinyl;
    if (v) {
      setBandId(String(v.bandId));
      setAlbumTitle(v.albumTitle);
      setPrice(String(v.price));
      setReleaseYear(String(v.releaseYear));
      setLabel(v.label || "");
      setRuntime(v.runtimeSeconds ? formatDuration(v.runtimeSeconds) : "");
      setInitialStock(String(v.stock));
      setImage(v.image);
      setDescription(v.description || "");
    } else {
      const defaultBandId = vinylModal.presetBandId
        ? String(vinylModal.presetBandId)
        : sortedBands[0]
          ? String(sortedBands[0].bandId)
          : "";
      setBandId(defaultBandId);
      setAlbumTitle("");
      setPrice("");
      setReleaseYear(String(new Date().getFullYear()));
      setLabel("");
      setRuntime("");
      setInitialStock("10");
      setImage("");
      setDescription("");
    }
    setError("");
    const timer = window.setTimeout(() => titleRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [vinylModal, sortedBands]);

  if (!vinylModal.open) return null;

  const isEdit = Boolean(vinylModal.vinyl);
  const previewUrl = image.trim();
  const showPreview = isSafeHttpUrl(previewUrl);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedTitle = albumTitle.trim();
    const parsedPrice = Number.parseFloat(price);
    const parsedYear = Number.parseInt(releaseYear, 10);
    const trimmedImage = image.trim();
    const trimmedLabel = label.trim() || null;
    const trimmedDescription = description.trim() || null;
    const runtimeSeconds = parseDurationInput(runtime);

    if (!trimmedTitle || !trimmedImage) {
      setError("Album title and cover image URL are required.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError("Enter a valid non-negative price.");
      return;
    }
    if (!Number.isInteger(parsedYear) || parsedYear < 1900) {
      setError("Enter a valid release year.");
      return;
    }
    if (Number.isNaN(runtimeSeconds)) {
      setError("Runtime must be m:ss (e.g. 48:43) or a positive number of seconds.");
      return;
    }

    setSubmitting(true);
    try {
      if (vinylModal.vinyl) {
        await adminApi.updateVinyl(vinylModal.vinyl.vinylId, {
          albumTitle: trimmedTitle,
          price: parsedPrice,
          releaseYear: parsedYear,
          image: trimmedImage,
          description: trimmedDescription,
          label: trimmedLabel,
          runtimeSeconds,
        });
        showToast(`Updated "${trimmedTitle}".`, "success");
        closeVinylModal();
        await refreshAllData(true);
      } else {
        const parsedBandId = Number.parseInt(bandId, 10);
        const parsedStock = Number.parseInt(initialStock, 10);
        if (!Number.isInteger(parsedStock) || parsedStock < 0) {
          setError("Initial stock must be 0 or greater.");
          setSubmitting(false);
          return;
        }

        const created = await adminApi.createVinyl({
          albumTitle: trimmedTitle,
          price: parsedPrice,
          releaseYear: parsedYear,
          image: trimmedImage,
          bandId: parsedBandId,
          initialStock: parsedStock,
          description: trimmedDescription,
          label: trimmedLabel,
          runtimeSeconds,
        });
        showToast(`Created "${trimmedTitle}". Click it to add tracks!`, "success");
        closeVinylModal();
        await refreshAllData(true);
        if (created?.vinylId) {
          navigate(`/vinyls/${created.vinylId}`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save vinyl.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-wrap"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vinylModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeVinylModal();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="vinylModalTitle">
            {isEdit ? `Edit Vinyl — ${vinylModal.vinyl!.albumTitle}` : "New Vinyl"}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={closeVinylModal}>
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {error && (
              <div className="form-alert" role="alert">
                {error}
              </div>
            )}

            {!isEdit && (
              <div className="form-group">
                <label htmlFor="vinylBandSelect">Band</label>
                <select
                  id="vinylBandSelect"
                  className="form-control"
                  value={bandId}
                  onChange={(e) => setBandId(e.target.value)}
                  required
                >
                  {sortedBands.map((band) => (
                    <option key={band.bandId} value={String(band.bandId)}>
                      {band.bandName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="vinylTitleInput">Album Title</label>
              <input
                ref={titleRef}
                id="vinylTitleInput"
                className="form-control"
                type="text"
                maxLength={200}
                placeholder="e.g. From Mars to Sirius"
                value={albumTitle}
                onChange={(e) => setAlbumTitle(e.target.value)}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="vinylPriceInput">Price (USD)</label>
                <input
                  id="vinylPriceInput"
                  className="form-control"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="34.99"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="vinylYearInput">Release Year</label>
                <input
                  id="vinylYearInput"
                  className="form-control"
                  type="number"
                  min="1950"
                  max="2099"
                  placeholder="2005"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="vinylLabelInput">Record Label (optional)</label>
                <input
                  id="vinylLabelInput"
                  className="form-control"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Roadrunner"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="vinylRuntimeInput">Runtime (m:ss or sec, optional)</label>
                <input
                  id="vinylRuntimeInput"
                  className="form-control mono"
                  type="text"
                  placeholder="e.g. 48:43"
                  value={runtime}
                  onChange={(e) => setRuntime(e.target.value)}
                />
              </div>
            </div>

            {!isEdit && (
              <div className="form-group">
                <label htmlFor="vinylStockInput">Initial Stock</label>
                <input
                  id="vinylStockInput"
                  className="form-control"
                  type="number"
                  min="0"
                  step="1"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="form-group">
              <label htmlFor="vinylImageInput">Cover Image URL</label>
              <input
                id="vinylImageInput"
                className="form-control"
                type="url"
                placeholder="https://..."
                value={image}
                onChange={(e) => setImage(e.target.value)}
                required
              />
              {showPreview && (
                <div className="image-preview-row">
                  <img
                    src={previewUrl}
                    className="image-preview-thumb"
                    alt="Album cover preview"
                  />
                  <span className="form-hint">Live preview</span>
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="vinylDescriptionInput">Album Description (optional)</label>
              <textarea
                id="vinylDescriptionInput"
                className="form-control"
                rows={3}
                maxLength={1000}
                placeholder="Short editorial description shown on the storefront..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={closeVinylModal}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
              {isEdit ? "Save Changes" : "Create Vinyl"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
