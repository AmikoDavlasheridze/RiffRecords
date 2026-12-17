import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { storeApi } from "../api/client";
import type { BandDetails } from "../types/models";
import { isSafeHttpUrl } from "../utils/format";

export function BandBioPage() {
  const { id } = useParams<{ id: string }>();

  const [band, setBand] = useState<BandDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    document.title = "Band Biography — RiffRecords";

    if (!id) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(false);

    storeApi
      .getBandById(id, controller.signal)
      .then((data) => {
        if (!data) {
          setBand(null);
          setNotFound(true);
        } else {
          setBand(data);
          document.title = `${data.bandName} — RiffRecords`;
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error(err);
        setError(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [id]);

  const famousTracks =
    band?.vinyls.flatMap((album) =>
      (album.tracks || [])
        .filter((track) => track.isFamous)
        .map((track) => ({
          key: `${album.vinylId}-${track.trackNumber}-${track.name}`,
          label: `${track.name} — ${album.albumTitle} (${album.releaseYear})`,
        }))
    ) ?? [];

  return (
    <main className="bio-layout">
      <Link
        className="back-link"
        to={band ? `/bands/${encodeURIComponent(String(band.bandId))}` : "/shop"}
      >
        {band ? `← Back to ${band.bandName}` : "← Back to Shop"}
      </Link>

      {!id ? (
        <div className="bio-section">
          <p style={{ color: "var(--color-danger-text)" }}>
            No band selected.{" "}
            <Link to="/shop" style={{ color: "var(--color-accent)" }}>
              Go back to shop.
            </Link>
          </p>
        </div>
      ) : error ? (
        <div className="bio-section">
          <p style={{ color: "var(--color-danger-text)" }}>
            Couldn&apos;t load band data. Is the API running?
          </p>
        </div>
      ) : !loading && notFound ? (
        <div className="bio-section">
          <p style={{ color: "var(--color-danger-text)" }}>
            Band not found.{" "}
            <Link to="/shop" style={{ color: "var(--color-accent)" }}>
              Go back to shop.
            </Link>
          </p>
        </div>
      ) : (
        <div>
          <div className="bio-band-header">
            {band && isSafeHttpUrl(band.bandPicture) ? (
              <img className="bio-band-image" src={band.bandPicture} alt={band.bandName} />
            ) : (
              <div className="bio-band-image" />
            )}

            <div className="bio-band-info">
              <span className="bio-band-genre">{band?.genre ?? ""}</span>
              <h1>{loading ? "Loading…" : band?.bandName}</h1>
              {band?.bio && <p className="bio-band-bio">{band.bio}</p>}
            </div>
          </div>

          <section className="bio-section">
            <h2>History &amp; Formation</h2>
            <p>
              {loading
                ? "Loading…"
                : band?.history || "No biography history has been written for this band yet."}
            </p>
          </section>

          <section className="bio-section">
            <h2>Most Famous Tracks</h2>
            <ul className="bio-track-list">
              {famousTracks.length === 0 ? (
                <li style={{ color: "var(--color-muted)" }}>
                  No featured tracks highlighted yet.
                </li>
              ) : (
                famousTracks.map((item) => (
                  <li key={item.key} className="track-title">
                    {item.label}
                  </li>
                ))
              )}
            </ul>
          </section>

          <section className="bio-section">
            <h2>Discography</h2>
            <ul className="bio-album-list">
              {!band?.vinyls || band.vinyls.length === 0 ? (
                <li style={{ color: "var(--color-muted)" }}>
                  No vinyl releases in catalog yet.
                </li>
              ) : (
                band.vinyls.map((album) => (
                  <li key={album.vinylId}>
                    <span className="track-title">{album.albumTitle}</span>
                    <span className="track-year">{album.releaseYear}</span>
                  </li>
                ))
              )}
            </ul>
          </section>

          <section className="bio-section">
            <h2>Key Achievements</h2>
            <ul className="bio-track-list">
              {!band?.achievements || band.achievements.length === 0 ? (
                <li style={{ color: "var(--color-muted)" }}>No achievements listed yet.</li>
              ) : (
                band.achievements.map((achievement, idx) => (
                  <li key={`${idx}-${achievement}`} className="track-title">
                    {achievement}
                  </li>
                ))
              )}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
