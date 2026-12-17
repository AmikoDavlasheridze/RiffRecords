import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminApi } from "../api/client";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";
import { isSafeHttpUrl } from "../utils/format";

export function BandModal() {
  const { bandModal, closeBandModal, refreshAllData } = useAdmin();
  const { showToast } = useToast();

  const [bandName, setBandName] = useState("");
  const [genre, setGenre] = useState("");
  const [bandPicture, setBandPicture] = useState("");
  const [bio, setBio] = useState("");
  const [history, setHistory] = useState("");
  const [achievementsText, setAchievementsText] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!bandModal.open) return;
    const b = bandModal.band;
    setBandName(b ? b.bandName : "");
    setGenre(b ? b.genre : "");
    setBandPicture(b ? b.bandPicture : "");
    setBio(b?.bio || "");
    setHistory(b?.history || "");
    setAchievementsText(Array.isArray(b?.achievements) ? b.achievements.join("\n") : "");
    setError("");
    const timer = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [bandModal]);

  if (!bandModal.open) return null;

  const isEdit = Boolean(bandModal.band);
  const previewUrl = bandPicture.trim();
  const showPreview = isSafeHttpUrl(previewUrl);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    const achievements = achievementsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const dto = {
      bandName: bandName.trim(),
      genre: genre.trim(),
      bandPicture: bandPicture.trim(),
      bio: bio.trim(),
      history: history.trim(),
      achievements,
    };

    if (!dto.bandName || !dto.genre || !dto.bandPicture) {
      setError("Band name, genre, and image URL are all required.");
      return;
    }

    setSubmitting(true);
    try {
      if (bandModal.band) {
        await adminApi.updateBand(bandModal.band.bandId, dto);
        showToast(`Updated "${dto.bandName}".`, "success");
      } else {
        await adminApi.createBand(dto);
        showToast(`Created "${dto.bandName}".`, "success");
      }
      closeBandModal();
      await refreshAllData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save band.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-wrap"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bandModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeBandModal();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="bandModalTitle">
            {isEdit ? `Edit Band — ${bandModal.band!.bandName}` : "New Band"}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={closeBandModal}>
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

            <div className="form-group">
              <label htmlFor="bandNameInput">Band Name</label>
              <input
                ref={nameRef}
                id="bandNameInput"
                className="form-control"
                type="text"
                maxLength={256}
                placeholder="e.g. Gojira"
                value={bandName}
                onChange={(e) => setBandName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="bandGenreInput">Genre</label>
              <input
                id="bandGenreInput"
                className="form-control"
                type="text"
                maxLength={100}
                placeholder="e.g. Progressive Metal"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="bandPictureInput">Band Image URL</label>
              <input
                id="bandPictureInput"
                className="form-control"
                type="url"
                placeholder="https://..."
                value={bandPicture}
                onChange={(e) => setBandPicture(e.target.value)}
                required
              />
              {showPreview && (
                <div className="image-preview-row">
                  <img
                    src={previewUrl}
                    className="image-preview-thumb"
                    alt="Band preview"
                  />
                  <span className="form-hint">Live preview</span>
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="bandBioInput">Short Bio (shown on band page)</label>
              <textarea
                id="bandBioInput"
                className="form-control"
                rows={2}
                placeholder="One or two sentences introducing the band..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="bandHistoryInput">
                Full Biography &amp; History (shown on bio page)
              </label>
              <textarea
                id="bandHistoryInput"
                className="form-control"
                rows={4}
                placeholder="Formation, evolution, landmark albums..."
                value={history}
                onChange={(e) => setHistory(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="bandAchievementsInput">
                Key Achievements (one per line, optional)
              </label>
              <textarea
                id="bandAchievementsInput"
                className="form-control"
                rows={4}
                placeholder={"Platinum certification\nGrammy Award for Best Metal Performance"}
                value={achievementsText}
                onChange={(e) => setAchievementsText(e.target.value)}
              />
              <div className="form-hint">One achievement per line · max 200 characters each</div>
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={closeBandModal}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
              {isEdit ? "Update Band" : "Create Band"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
