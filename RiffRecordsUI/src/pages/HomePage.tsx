import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { storeApi } from "../api/client";
import type { BandSummary } from "../types/models";
import { isSafeHttpUrl } from "../utils/format";

export function HomePage() {
  const [bands, setBands] = useState<BandSummary[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    document.title = "RiffRecords — Alternative & Heavy Metal Vinyl";
    const controller = new AbortController();

    storeApi
      .getBands(controller.signal)
      .then((data) => {
        setBands(Array.isArray(data) ? data.slice(0, 4) : []);
        setError(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error(err);
        setError(true);
      });

    return () => controller.abort();
  }, []);

  return (
    <main>
      <section className="hero groove-field">
        <p className="eyebrow">Pressed loud. Shipped careful.</p>
        <h1>
          VINYL FOR THE <span>HEAVY</span> &amp; THE STRANGE.
        </h1>
        <p>
          Deftones, Tool, Slipknot, System of a Down — first presses, deep cuts, and everything
          your local record shop doesn&apos;t stock. Straight to your turntable.
        </p>
        <div className="hero-actions">
          <Link to="/shop" className="btn btn-primary">
            Browse the Shop
          </Link>
          <a href="#featured" className="btn btn-outline">
            See Featured Bands
          </a>
        </div>
      </section>

      <section className="section" id="featured">
        <div className="container">
          <div className="section-head">
            <h2>Featured Bands</h2>
            <Link className="see-all" to="/shop">
              View full catalog →
            </Link>
          </div>
          <div className="grid">
            {error ? (
              <p className="stock-out">
                Couldn&apos;t load bands right now. Is the API running?
              </p>
            ) : (
              bands.map((band) => (
                <Link
                  key={band.bandId}
                  className="band-card"
                  to={`/bands/${encodeURIComponent(String(band.bandId))}`}
                >
                  <div className="card-media">
                    {isSafeHttpUrl(band.bandPicture) && (
                      <img src={band.bandPicture} alt={band.bandName} />
                    )}
                  </div>
                  <div className="card-body">
                    <span className="eyebrow">{band.genre}</span>
                    <h3>{band.bandName}</h3>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
