import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { adminApi } from "../api/client";
import { StockPill } from "../components/Pills";
import { SafeImage } from "../components/SafeImage";
import { StockAdjustmentBar } from "../components/StockAdjustmentBar";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";
import type { AdminTrack, VinylDetails } from "../types/models";
import { formatDuration, formatMoney, parseDurationInput } from "../utils/format";

export function VinylDetailPage() {
  const { vinylId: rawVinylId } = useParams<{ vinylId: string }>();
  const vinylId = Number.parseInt(rawVinylId || "", 10);

  const {
    dataVersion,
    refreshAllData,
    setTopbarMeta,
    openEditVinylModalWithDetails,
    promptDeleteVinyl,
    openConfirmModal,
  } = useAdmin();
  const { showToast, showErrorToast } = useToast();
  const navigate = useNavigate();

  const [details, setDetails] = useState<VinylDetails | null>(null);
  const [loading, setLoading] = useState(true);

  // Track form state
  const [editingTrack, setEditingTrack] = useState<AdminTrack | null>(null);
  const [trackNumber, setTrackNumber] = useState("1");
  const [trackName, setTrackName] = useState("");
  const [trackDuration, setTrackDuration] = useState("");
  const [trackFamous, setTrackFamous] = useState(false);
  const [trackAlert, setTrackAlert] = useState("");
  const [savingTrack, setSavingTrack] = useState(false);
  const [busyFamousId, setBusyFamousId] = useState<number | null>(null);

  const trackNameRef = useRef<HTMLInputElement>(null);

  const resetTrackForm = useCallback((tracks: AdminTrack[] = []) => {
    setEditingTrack(null);
    setTrackName("");
    setTrackDuration("");
    setTrackFamous(false);
    setTrackAlert("");
    const maxNo = tracks.reduce((m, t) => Math.max(m, Number(t.trackNumber) || 0), 0);
    setTrackNumber(String(maxNo + 1));
  }, []);

  useEffect(() => {
    if (!Number.isInteger(vinylId) || vinylId <= 0) {
      navigate("/vinyls", { replace: true });
      return;
    }

    let cancelled = false;
    setLoading(true);
    adminApi
      .getVinylDetails(vinylId)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          showToast("Vinyl not found.", "error");
          navigate("/vinyls", { replace: true });
          return;
        }
        setDetails(res);
      })
      .catch((err) => {
        if (!cancelled) showErrorToast(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [vinylId, dataVersion, navigate, showErrorToast, showToast]);

  // Keep auto-filled next track number synced when not editing
  useEffect(() => {
    if (details && !editingTrack) {
      const tracks = details.tracks || [];
      const maxNo = tracks.reduce((m, t) => Math.max(m, Number(t.trackNumber) || 0), 0);
      setTrackNumber(String(maxNo + 1));
    }
  }, [details, editingTrack]);

  useEffect(() => {
    if (details) {
      setTopbarMeta({
        title: details.albumTitle,
        subtitle: `${details.bandName} (${details.releaseYear})`,
      });
    } else {
      setTopbarMeta({
        title: "Vinyl & Tracklist",
        subtitle: "Edit album info, adjust stock, and pick the popular track",
      });
    }
  }, [details, setTopbarMeta]);

  function startEditTrack(track: AdminTrack) {
    setEditingTrack(track);
    setTrackNumber(String(track.trackNumber));
    setTrackName(track.name);
    setTrackDuration(track.durationSeconds ? formatDuration(track.durationSeconds) : "");
    setTrackFamous(false);
    setTrackAlert("");
    window.setTimeout(() => trackNameRef.current?.focus(), 0);
  }

  async function handleSetFamousTrack(track: AdminTrack) {
    if (!details) return;
    setBusyFamousId(track.id);
    try {
      await adminApi.setFamousTrack(details.vinylId, track.id);
      showToast(`"${track.name}" is now the album's popular track ★.`, "success");
      await refreshAllData(true);
    } catch (err) {
      showErrorToast(err);
    } finally {
      setBusyFamousId(null);
    }
  }

  function promptDeleteTrack(track: AdminTrack) {
    if (!details) return;
    const currentVinylId = details.vinylId;
    openConfirmModal({
      title: `Delete Track #${track.trackNumber}?`,
      message: `Remove "${track.name}" from this album's tracklist?`,
      confirmLabel: "Delete Track",
      onConfirm: async () => {
        await adminApi.deleteTrack(currentVinylId, track.id);
        showToast(`Removed track "${track.name}".`, "success");
        if (editingTrack?.id === track.id) {
          resetTrackForm(details.tracks.filter((t) => t.id !== track.id));
        }
        await refreshAllData(true);
      },
    });
  }

  async function handleTrackSubmit(e: FormEvent) {
    e.preventDefault();
    setTrackAlert("");
    if (!details) return;

    const parsedNo = Number.parseInt(trackNumber, 10);
    const trimmedName = trackName.trim();
    const durationSeconds = parseDurationInput(trackDuration);

    if (!Number.isInteger(parsedNo) || parsedNo <= 0) {
      setTrackAlert("Track number must be a positive whole number.");
      return;
    }
    if (!trimmedName) {
      setTrackAlert("Track name cannot be blank.");
      return;
    }
    if (Number.isNaN(durationSeconds)) {
      setTrackAlert("Length must be m:ss (e.g. 4:15) or positive seconds.");
      return;
    }

    setSavingTrack(true);
    try {
      if (editingTrack) {
        await adminApi.updateTrack(details.vinylId, editingTrack.id, {
          trackNumber: parsedNo,
          name: trimmedName,
          durationSeconds,
          isFamous: false,
        });
        showToast(`Updated track #${parsedNo} "${trimmedName}".`, "success");
        resetTrackForm(details.tracks);
      } else {
        const alreadyHasFamous = (details.tracks || []).some((t) => t.isFamous);

        // If album already has a famous track and admin checked ★, create non-famous then swap atomically.
        const created = await adminApi.addTrack(details.vinylId, {
          trackNumber: parsedNo,
          name: trimmedName,
          durationSeconds,
          isFamous: trackFamous && !alreadyHasFamous,
        });

        if (trackFamous && alreadyHasFamous && created?.id) {
          await adminApi.setFamousTrack(details.vinylId, created.id);
        }

        showToast(`Added track #${parsedNo} "${trimmedName}".`, "success");
        resetTrackForm(details.tracks);
      }
      await refreshAllData(true);
    } catch (err) {
      setTrackAlert(err instanceof Error ? err.message : "Could not save track.");
    } finally {
      setSavingTrack(false);
    }
  }

  if (!details) {
    return (
      <section className="view-section">
        <div className="panel empty-state">
          {loading ? "Loading vinyl details…" : "Vinyl not found."}
        </div>
      </section>
    );
  }

  const tracks = Array.isArray(details.tracks) ? details.tracks : [];
  const famous = tracks.find((t) => t.isFamous);

  return (
    <section className="view-section">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <button type="button" className="crumb-btn" onClick={() => navigate("/bands")}>
          Bands
        </button>
        <span className="crumb-sep">/</span>
        <button
          type="button"
          className="crumb-btn"
          onClick={() => navigate(`/bands/${details.bandId}`)}
        >
          {details.bandName}
        </button>
        <span className="crumb-sep">/</span>
        <span className="crumb-current">{details.albumTitle}</span>
      </nav>

      <div className="entity-hero">
        <div className="entity-hero-cover">
          <SafeImage url={details.image} alt={details.albumTitle} />
        </div>

        <div className="entity-hero-info">
          <div className="entity-hero-top">
            <div>
              <span className="entity-eyebrow">
                {details.bandName} · {details.releaseYear}
              </span>
              <h2>{details.albumTitle}</h2>
            </div>

            <div className="row-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => openEditVinylModalWithDetails(details)}
              >
                Edit Vinyl
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() =>
                  promptDeleteVinyl(details, () => navigate(`/bands/${details.bandId}`))
                }
              >
                Delete Vinyl
              </button>
            </div>
          </div>

          <dl className="meta-strip">
            <div>
              <dt>Label</dt>
              <dd className="mono">{details.label || "—"}</dd>
            </div>
            <div>
              <dt>Released</dt>
              <dd className="mono">{details.releaseYear}</dd>
            </div>
            <div>
              <dt>Runtime</dt>
              <dd className="mono">{formatDuration(details.runtimeSeconds)}</dd>
            </div>
            <div>
              <dt>Price</dt>
              <dd className="mono text-gold">{formatMoney(details.price)}</dd>
            </div>
          </dl>

          {details.description && (
            <p className="entity-description">{details.description}</p>
          )}

          <div className="stock-control-panel">
            <div className="row-actions">
              <span className="kpi-label">Inventory:</span>
              <StockPill stock={details.stock} />
            </div>
            <StockAdjustmentBar vinyl={details} showExtraButtons />
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Tracklist</h2>
            <span className="text-muted mono">
              {famous
                ? `★ Popular Track: #${famous.trackNumber} ${famous.name}`
                : "No popular track selected yet — click ★ Set Popular on any track below."}
            </span>
          </div>
          <span className="nav-count">
            {tracks.length} track{tracks.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 64 }}>#</th>
                <th>Track</th>
                <th style={{ width: 100 }}>Length</th>
                <th style={{ width: 260 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tracks.length === 0 ? (
                <tr>
                  <td className="empty-state" colSpan={4}>
                    No tracks on this album yet. Add the first track below.
                  </td>
                </tr>
              ) : (
                tracks.map((track) => (
                  <tr
                    key={track.id}
                    className={track.isFamous ? "track-row is-famous" : "track-row"}
                  >
                    <td className="mono text-muted">{track.trackNumber}</td>
                    <td>
                      <span className="track-title-text">{track.name}</span>
                      {track.isFamous && <span className="famous-badge">★ Popular</span>}
                    </td>
                    <td className="mono text-muted">
                      {formatDuration(track.durationSeconds)}
                    </td>
                    <td>
                      <div className="row-actions">
                        {!track.isFamous && (
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            disabled={busyFamousId === track.id}
                            onClick={() => void handleSetFamousTrack(track)}
                          >
                            ★ Set Popular
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => startEditTrack(track)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-xs"
                          onClick={() => promptDeleteTrack(track)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="track-form-bar">
          <div className="kpi-label" style={{ marginBottom: 10 }}>
            {editingTrack
              ? `Edit Track #${editingTrack.trackNumber} — ${editingTrack.name}`
              : "Add Track"}
          </div>

          {trackAlert && (
            <div className="form-alert" role="alert">
              {trackAlert}
            </div>
          )}

          <form onSubmit={handleTrackSubmit} noValidate>
            <div className="track-form-grid">
              <div>
                <label
                  htmlFor="trackNumberInput"
                  className="kpi-label"
                  style={{ display: "block", marginBottom: 5 }}
                >
                  Track #
                </label>
                <input
                  id="trackNumberInput"
                  className="form-control mono"
                  type="number"
                  min={1}
                  step={1}
                  placeholder="1"
                  value={trackNumber}
                  onChange={(e) => setTrackNumber(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="trackNameInput"
                  className="kpi-label"
                  style={{ display: "block", marginBottom: 5 }}
                >
                  Track Name
                </label>
                <input
                  ref={trackNameRef}
                  id="trackNameInput"
                  className="form-control"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Change (In the House of Flies)"
                  value={trackName}
                  onChange={(e) => setTrackName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="trackDurationInput"
                  className="kpi-label"
                  style={{ display: "block", marginBottom: 5 }}
                >
                  Length (m:ss)
                </label>
                <input
                  id="trackDurationInput"
                  className="form-control mono"
                  type="text"
                  placeholder="4:59"
                  value={trackDuration}
                  onChange={(e) => setTrackDuration(e.target.value)}
                />
              </div>

              <div className="row-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingTrack}
                >
                  {editingTrack ? "Save Track" : "+ Add Track"}
                </button>
                {editingTrack && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => resetTrackForm(tracks)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {!editingTrack && (
              <label className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={trackFamous}
                  onChange={(e) => setTrackFamous(e.target.checked)}
                />
                <span>Mark as this album&apos;s popular track (★)</span>
              </label>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
