import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { adminApi } from "../api/client";
import { StockPill } from "../components/Pills";
import { SafeImage } from "../components/SafeImage";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";
import type { BandDetails } from "../types/models";
import { formatMoney } from "../utils/format";

export function BandDetailPage() {
  const { bandId: rawBandId } = useParams<{ bandId: string }>();
  const bandId = Number.parseInt(rawBandId || "", 10);

  const {
    bands,
    vinyls,
    dataVersion,
    setTopbarMeta,
    openEditBandModal,
    promptDeleteBand,
    openCreateVinylModal,
    openEditVinylModal,
    promptDeleteVinyl,
  } = useAdmin();
  const { showErrorToast } = useToast();
  const navigate = useNavigate();

  const [details, setDetails] = useState<BandDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);

  const bandFromList = useMemo(
    () => bands.find((b) => b.bandId === bandId) ?? null,
    [bands, bandId]
  );

  const band = bandFromList ?? details;

  useEffect(() => {
    if (!Number.isInteger(bandId) || bandId <= 0) {
      navigate("/bands", { replace: true });
      return;
    }

    let cancelled = false;
    setLoadingDetails(true);
    adminApi
      .getBandDetails(bandId)
      .then((res) => {
        if (cancelled) return;
        setDetails(res ?? null);
        if (!res && bands.length > 0 && !bands.some((b) => b.bandId === bandId)) {
          navigate("/bands", { replace: true });
        }
      })
      .catch((err) => {
        if (!cancelled) showErrorToast(err);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bandId, dataVersion, bands, navigate, showErrorToast]);

  useEffect(() => {
    if (band) {
      setTopbarMeta({
        title: band.bandName,
        subtitle: `${band.genre} · Select a vinyl to manage tracks & stock`,
      });
    } else {
      setTopbarMeta({
        title: "Band Catalog",
        subtitle: "Select a vinyl to manage its tracks and stock",
      });
    }
  }, [band, setTopbarMeta]);

  const bandVinyls = useMemo(
    () =>
      vinyls
        .filter((v) => v.bandId === bandId)
        .sort((a, b) => a.releaseYear - b.releaseYear),
    [vinyls, bandId]
  );

  if (!band) {
    return (
      <section className="view-section">
        <div className="panel empty-state">
          {loadingDetails ? "Loading band details…" : "Band not found."}
        </div>
      </section>
    );
  }

  return (
    <section className="view-section">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <button type="button" className="crumb-btn" onClick={() => navigate("/bands")}>
          Bands
        </button>
        <span className="crumb-sep">/</span>
        <span className="crumb-current">{band.bandName}</span>
      </nav>

      <div className="entity-hero">
        <div className="entity-hero-cover">
          <SafeImage url={band.bandPicture} alt={band.bandName} />
        </div>

        <div className="entity-hero-info">
          <div className="entity-hero-top">
            <div>
              <span className="entity-eyebrow">{band.genre}</span>
              <h2>{band.bandName}</h2>
              <div className="text-muted mono">
                /{band.slug} · {bandVinyls.length} vinyl{bandVinyls.length === 1 ? "" : "s"}
              </div>
            </div>

            <div className="row-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => void openEditBandModal(band.bandId)}
              >
                Edit Band &amp; Bio
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => promptDeleteBand(band, () => navigate("/bands"))}
              >
                Delete Band
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="panel-head">
          <h2>Biography &amp; Achievements</h2>
          <button
            type="button"
            className="panel-link"
            onClick={() => void openEditBandModal(band.bandId)}
          >
            Edit Bio &amp; History →
          </button>
        </div>

        <div className="panel-body">
          {loadingDetails && !details ? (
            <p className="text-muted mono">Loading biography…</p>
          ) : !details ||
            (!details.bio &&
              !details.history &&
              (!details.achievements || details.achievements.length === 0)) ? (
            <p className="text-muted mono">
              No biography or achievements yet — click &quot;Edit Bio &amp; History&quot; to
              write them.
            </p>
          ) : (
            <div className="bio-panel-grid">
              <div>
                <div className="bio-block">
                  <h3>Short Bio (Band Page)</h3>
                  <p className={details.bio ? undefined : "text-muted"}>
                    {details.bio || "Not set."}
                  </p>
                </div>
                <div className="bio-block">
                  <h3>Full Biography &amp; History (Bio Page)</h3>
                  <p className={details.history ? undefined : "text-muted"}>
                    {details.history || "Not set."}
                  </p>
                </div>
              </div>

              <div className="bio-block">
                <h3>Key Achievements ({details.achievements?.length || 0})</h3>
                {details.achievements && details.achievements.length > 0 ? (
                  <ul className="achievements-list">
                    {details.achievements.map((item, idx) => (
                      <li key={`${idx}-${item}`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted">None added yet.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="toolbar">
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.5rem",
            letterSpacing: "0.03em",
          }}
        >
          Discography &amp; Vinyls
        </h2>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => openCreateVinylModal(band.bandId)}
        >
          + New Vinyl for Band
        </button>
      </div>

      <div className="cards-grid">
        {bandVinyls.length === 0 ? (
          <div className="panel empty-state">
            No vinyls yet for {band.bandName}. Click &quot;+ New Vinyl for Band&quot; to add
            one.
          </div>
        ) : (
          bandVinyls.map((vinyl) => {
            const openVinyl = () => navigate(`/vinyls/${vinyl.vinylId}`);
            return (
              <article
                key={vinyl.vinylId}
                className="vinyl-card-admin"
                tabIndex={0}
                role="button"
                aria-label={`Manage tracks for ${vinyl.albumTitle}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  openVinyl();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    if ((e.target as HTMLElement).closest("button")) return;
                    e.preventDefault();
                    openVinyl();
                  }
                }}
              >
                <div className="vinyl-card-cover">
                  <SafeImage url={vinyl.image} alt={vinyl.albumTitle} />
                </div>

                <div className="band-card-body">
                  <span className="eyebrow">Released {vinyl.releaseYear}</span>
                  <h3>{vinyl.albumTitle}</h3>
                  <div
                    className="row-actions"
                    style={{ marginTop: "auto", paddingTop: 8 }}
                  >
                    <span className="mono text-gold">{formatMoney(vinyl.price)}</span>
                    <StockPill stock={vinyl.stock} />
                  </div>
                </div>

                <div className="band-card-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => void openEditVinylModal(vinyl.vinylId)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-xs"
                    onClick={() => promptDeleteVinyl(vinyl)}
                  >
                    Delete
                  </button>
                  <span className="band-card-open">Tracks →</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
