async function loadBandBio() {
  const params = new URLSearchParams(window.location.search);
  const bandId = params.get("id");
  const wrapper = document.getElementById("bandBioWrapper");

  if (!bandId) {
    wrapper.replaceChildren();
    const emptyState = document.createElement("div");
    emptyState.className = "section";
    const p = document.createElement("p");
    p.style.color = "var(--color-danger-text)";
    p.textContent = "No band selected. ";
    const link = document.createElement("a");
    link.href = "shop.html";
    link.style.color = "var(--color-accent)";
    link.textContent = "Go back to shop.";
    p.appendChild(link);
    emptyState.appendChild(p);
    wrapper.appendChild(emptyState);
    return;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/band/${encodeURIComponent(bandId)}`);
    if (!res.ok && res.status !== 404) {
      throw new Error(`API error: ${res.status}`);
    }
    const band = res.status === 404 ? null : await res.json();

    if (!band) {
      wrapper.replaceChildren();
      const emptyState = document.createElement("div");
      emptyState.className = "section";
      const p = document.createElement("p");
      p.style.color = "var(--color-danger-text)";
      p.textContent = "Band not found. ";
      const link = document.createElement("a");
      link.href = "shop.html";
      link.style.color = "var(--color-accent)";
      link.textContent = "Go back to shop.";
      p.appendChild(link);
      emptyState.appendChild(p);
      wrapper.appendChild(emptyState);
      return;
    }

    document.title = `${band.bandName} — RiffRecords`;

    const backLink = document.getElementById("backToBandLink");
    if (backLink) {
      backLink.href = `band-details.html?id=${encodeURIComponent(band.bandId)}`;
      backLink.textContent = `← Back to ${band.bandName}`;
    }

    const imgEl = document.getElementById("bandImage");
    if (StoreAuth.isSafeHttpUrl(band.bandPicture)) {
      imgEl.src = band.bandPicture;
    }
    imgEl.alt = band.bandName;

    document.getElementById("bandGenre").textContent = band.genre;
    document.getElementById("bandName").textContent = band.bandName;
    document.getElementById("bandBio").textContent = band.bio || "";
    document.getElementById("bandHistory").textContent =
      band.history || "No biography history has been written for this band yet.";

    const tracksList = document.getElementById("famousTracksList");
    tracksList.replaceChildren();
    let famousCount = 0;
    (band.vinyls || []).forEach((album) => {
      (album.tracks || [])
        .filter((track) => track.isFamous)
        .forEach((track) => {
          famousCount += 1;
          const li = document.createElement("li");
          li.className = "track-title";
          li.textContent = `${track.name} — ${album.albumTitle} (${album.releaseYear})`;
          tracksList.appendChild(li);
        });
    });
    if (famousCount === 0) {
      const li = document.createElement("li");
      li.style.color = "var(--color-muted)";
      li.textContent = "No featured tracks highlighted yet.";
      tracksList.appendChild(li);
    }

    const albumsList = document.getElementById("discographyList");
    albumsList.replaceChildren();
    if (!band.vinyls || band.vinyls.length === 0) {
      const li = document.createElement("li");
      li.style.color = "var(--color-muted)";
      li.textContent = "No vinyl releases in catalog yet.";
      albumsList.appendChild(li);
    } else {
      band.vinyls.forEach((album) => {
        const li = document.createElement("li");
        const title = document.createElement("span");
        title.className = "track-title";
        title.textContent = album.albumTitle;
        const year = document.createElement("span");
        year.className = "track-year";
        year.textContent = String(album.releaseYear);
        li.append(title, year);
        albumsList.appendChild(li);
      });
    }

    const achievementsList = document.getElementById("achievementsList");
    achievementsList.replaceChildren();
    if (!band.achievements || band.achievements.length === 0) {
      const li = document.createElement("li");
      li.style.color = "var(--color-muted)";
      li.textContent = "No achievements listed yet.";
      achievementsList.appendChild(li);
    } else {
      band.achievements.forEach((achievement) => {
        const li = document.createElement("li");
        li.className = "track-title";
        li.textContent = achievement;
        achievementsList.appendChild(li);
      });
    }
  } catch (err) {
    wrapper.replaceChildren();
    const emptyState = document.createElement("div");
    emptyState.className = "section";
    const p = document.createElement("p");
    p.style.color = "var(--color-danger-text)";
    p.textContent = "Couldn't load band data. Is the API running?";
    emptyState.appendChild(p);
    wrapper.appendChild(emptyState);
    console.error(err);
  }
}

document.addEventListener("DOMContentLoaded", loadBandBio);