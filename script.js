const API_URL = "https://itunes.apple.com/search";
const STORAGE_KEYS = {
  favourites: "spotifyCloneFavourites",
  playlists: "spotifyClonePlaylists"
};

const $ = (id) => document.getElementById(id);
const songGrid = $("songGrid");
const searchForm = $("searchForm");
const searchInput = $("searchInput");
const statusMessage = $("statusMessage");
const pageHeading = $("pageHeading");
const sectionTitle = $("sectionTitle");
const sectionEyebrow = $("sectionEyebrow");
const resultCount = $("resultCount");
const loadMoreBtn = $("loadMoreBtn");
const playlistDialog = $("playlistDialog");
const playlistNameInput = $("playlistName");
const audio = new Audio();
audio.preload = "metadata";
const playBtn = $("play");
const prevBtn = $("prev");
const nextBtn = $("next");
const progress = $("progress");
const volume = $("volume");
const title = $("title");
const artist = $("artist");
const cover = $("cover");
let songs = [];
let currentSongIndex = -1;
let isPlaying = false;
let searchTimer;
let currentQuery = "";
let currentOffset = 0;
let currentView = "home";
let requestNumber = 0;

let favourites = readStorage(STORAGE_KEYS.favourites, []);
let playlists = readStorage(STORAGE_KEYS.playlists, []);

function readStorage(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : fallback;
  } catch (error) {
    console.warn(`Could not read ${key}`, error);
    return fallback;
  }
}

function saveStorage() {
  localStorage.setItem(STORAGE_KEYS.favourites, JSON.stringify(favourites));
  localStorage.setItem(STORAGE_KEYS.playlists, JSON.stringify(playlists));
}

function showStatus(message, type = "") {
  statusMessage.textContent = message;
  statusMessage.className = `status-message ${type}`.trim();
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
}

function getArtwork(url) {
  if (!url) return "https://placehold.co/300x300/202020/1DB954?text=Music";
  return url.replace(/100x100bb\.(jpg|png)/i, "600x600bb.$1");
}

function normalizeTrack(item) {
  return {
    id: String(item.trackId),
    name: item.trackName || "Unknown Track",
    artist: item.artistName || "Unknown Artist",
    album: item.collectionName || "Single",
    cover: getArtwork(item.artworkUrl100),
    path: item.previewUrl || "",
    duration: item.trackTimeMillis ? item.trackTimeMillis / 1000 : 30
  };
}

function isFavourite(songId) {
  return favourites.some((song) => String(song.id) === String(songId));
}

function setActiveNav(id) {
  document.querySelectorAll(".menu li").forEach((item) => item.classList.remove("active"));
  $(id)?.classList.add("active");
}

async function searchSongs(query, append = false) {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    showStatus("Please enter a song, artist or album name.", "error");
    searchInput.focus();
    return;
  }

  if (!append) {
    currentQuery = cleanQuery;
    currentOffset = 0;
    songs = [];
    songGrid.innerHTML = "";
    loadMoreBtn.hidden = true;
    sectionTitle.textContent = `Results for "${cleanQuery}"`;
    sectionEyebrow.textContent = "SEARCH RESULTS";
    pageHeading.textContent = "Search Music";
    currentView = "search";
    setActiveNav("searchNav");
    pauseSong();
    resetPlayer();
  }

  const thisRequest = ++requestNumber;
  showStatus(append ? "Loading more songs..." : "Searching songs...");
  try {
    const url = `${API_URL}?term=${encodeURIComponent(cleanQuery)}&entity=song&limit=50&offset=${currentOffset}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Music service request failed.");
    const data = await response.json();
    if (thisRequest !== requestNumber) return;

    const results = (data.results || []).filter((item) => item.trackName && item.artistName).map(normalizeTrack);
    const knownIds = new Set(songs.map((song) => song.id));
    const uniqueResults = results.filter((song) => !knownIds.has(song.id));
    songs = append ? [...songs, ...uniqueResults] : uniqueResults;
    currentOffset += 50;

    if (!append && songs.length === 0) {
      showStatus("No songs found. Try another song or artist name.", "empty");
      resultCount.textContent = "0 songs";
      return;
    }

    renderSongs(append);
    resultCount.textContent = `${songs.length} songs loaded`;
    showStatus(songs.length ? "Choose a song to play its available preview." : "No more results found.", "success");
    loadMoreBtn.hidden = results.length < 50;
  } catch (error) {
    console.error(error);
    if (thisRequest === requestNumber) showStatus("Could not load songs. Check your internet connection and try again.", "error");
  }
}

function renderSongs(append = false) {
  if (!append) songGrid.innerHTML = "";

  songs.forEach((song, index) => {
    if (append && songGrid.querySelector(`[data-song-id="${song.id}"]`)) return;

    const card = document.createElement("article");
    card.className = "card";
    card.dataset.songId = song.id;
    card.tabIndex = 0;
    card.setAttribute("role", "group");

    const image = document.createElement("img");
    image.src = song.cover;
    image.alt = `${song.name} artwork`;
    image.loading = "lazy";
    image.onerror = () => { image.src = "https://placehold.co/300x300/202020/1DB954?text=Music"; };

    const songName = document.createElement("h3");
    songName.textContent = song.name;
    const songArtist = document.createElement("p");
    songArtist.textContent = song.artist;

    const play = document.createElement("button");
    play.className = "card-play";
    play.type = "button";
    play.title = "Play song";
    play.setAttribute("aria-label", `Play ${song.name}`);
    play.innerHTML = '<i class="fa-solid fa-play"></i>';
    play.addEventListener("click", () => playSelectedSong(index));

    const heart = document.createElement("button");
    heart.className = `card-favourite ${isFavourite(song.id) ? "is-favourite" : ""}`;
    heart.type = "button";
    heart.title = isFavourite(song.id) ? "Remove from favourites" : "Add to favourites";
    heart.setAttribute("aria-label", heart.title);
    heart.innerHTML = `<i class="${isFavourite(song.id) ? "fa-solid" : "fa-regular"} fa-heart"></i>`;
    heart.addEventListener("click", () => toggleFavourite(song));

    card.addEventListener("click", (event) => {
      if (!event.target.closest("button")) playSelectedSong(index);
    });
    card.append(image, songName, songArtist, play, heart);
    songGrid.appendChild(card);
  });
}

function refreshCurrentGrid() {
  if (currentView === "favourites") renderCollection(favourites, "Your Favourites", "SAVED MUSIC");
  else if (currentView.startsWith("playlist:")) {
    const id = currentView.split(":")[1];
    const playlist = playlists.find((item) => item.id === id);
    if (playlist) renderCollection(playlist.songs, playlist.name, "YOUR PLAYLIST");
  } else if (currentView === "search") renderSongs();
}

function renderCollection(collection, heading, eyebrow) {
  songGrid.innerHTML = "";
  songs = [...collection];
  sectionTitle.textContent = heading;
  sectionEyebrow.textContent = eyebrow;
  pageHeading.textContent = heading;
  resultCount.textContent = `${songs.length} songs`;
  loadMoreBtn.hidden = true;

  if (!songs.length) {
    showStatus("Nothing here yet. Search for songs and save them using the heart button.", "empty");
    return;
  }
  showStatus("Select a song to play its available preview.", "success");
  renderSongs();
}

function toggleFavourite(song) {
  const exists = isFavourite(song.id);
  if (exists) favourites = favourites.filter((item) => String(item.id) !== String(song.id));
  else favourites.push(song);

  saveStorage();
  renderPlaylistNavigation();
  if (currentView === "favourites") renderCollection(favourites, "Your Favourites", "SAVED MUSIC");
  else renderSongs();

  updateCurrentFavouriteButton();
}

async function playSelectedSong(index) {
  const song = songs[index];
  if (!song) return;
  currentSongIndex = index;
  loadSong(index);
  if (!song.path) {
    pauseSong();
    showStatus("A preview is not available for this track. Try another song.", "error");
    return;
  }
  await playSong();
}

function loadSong(index) {
  const song = songs[index];
  if (!song) return false;
  currentSongIndex = index;
  title.textContent = song.name;
  artist.textContent = song.artist;
  cover.src = song.cover;
  cover.alt = `${song.name} artwork`;
  progress.value = 0;
  $("currentTime").textContent = "0:00";
  $("duration").textContent = "0:30";
  audio.src = song.path || "";
  audio.load();
  updateCurrentFavouriteButton();
  return Boolean(song.path);
}

async function playSong() {
  if (!audio.src) {
    if (songs.length) {
      const firstPlayable = songs.findIndex((song) => song.path);
      if (firstPlayable >= 0) return playSelectedSong(firstPlayable);
    }
    return;
  }
  try {
    await audio.play();
    isPlaying = true;
    updatePlayButton();
  } catch (error) {
    console.error("Playback error:", error);
    pauseSong();
    showStatus("This preview could not be played. Please try another track.", "error");
  }
}

function pauseSong() {
  audio.pause();
  isPlaying = false;
  updatePlayButton();
}

function updatePlayButton() {
  const icon = playBtn.querySelector("i");
  icon.classList.toggle("fa-play", !isPlaying);
  icon.classList.toggle("fa-pause", isPlaying);
  playBtn.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  playBtn.title = isPlaying ? "Pause" : "Play";
}

function resetPlayer() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  progress.value = 0;
  $("currentTime").textContent = "0:00";
  $("duration").textContent = "0:30";
  title.textContent = "Choose a song";
  artist.textContent = "Your music will appear here";
  cover.src = "https://placehold.co/100x100/202020/1DB954?text=Music";
  currentSongIndex = -1;
  updateCurrentFavouriteButton();
}

function playRelative(direction) {
  if (!songs.length) return;
  for (let step = 1; step <= songs.length; step++) {
    const index = (currentSongIndex + direction * step + songs.length) % songs.length;
    if (songs[index].path) {
      playSelectedSong(index);
      return;
    }
  }
  showStatus("No playable previews were found in this list.", "error");
}

function updateCurrentFavouriteButton() {
  const song = songs[currentSongIndex];
  const button = $("favoriteCurrentBtn");
  const saved = song && isFavourite(song.id);
  button.innerHTML = `<i class="${saved ? "fa-solid" : "fa-regular"} fa-heart"></i>`;
  button.classList.toggle("is-favourite", Boolean(saved));
  button.title = saved ? "Remove from favourites" : "Add to favourites";
}

function createPlaylist(name) {
  const cleanName = name.trim();
  if (!cleanName) return;
  const playlist = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: cleanName,
    songs: []
  };
  playlists.push(playlist);
  saveStorage();
  renderPlaylistNavigation();
  openPlaylist(playlist.id);
}

function renderPlaylistNavigation() {
  const list = $("playlistNavList");
  list.innerHTML = "";
  playlists.forEach((playlist) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = `<i class="fa-solid fa-music"></i>`;
    const name = document.createElement("span");
    name.textContent = playlist.name;
    button.appendChild(name);
    button.addEventListener("click", () => openPlaylist(playlist.id));
    item.appendChild(button);
    list.appendChild(item);
  });
}

function openPlaylist(id) {
  const playlist = playlists.find((item) => item.id === id);
  if (!playlist) return;
  currentView = `playlist:${id}`;
  setActiveNav("libraryNav");
  renderCollection(playlist.songs, playlist.name, "YOUR PLAYLIST");
}

function addCurrentSongToPlaylist() {
  const song = songs[currentSongIndex];
  if (!song) {
    showStatus("Choose a song first.", "error");
    return;
  }
  if (!playlists.length) {
    showStatus("Create a playlist first, then add songs to it.", "error");
    playlistDialog.showModal();
    return;
  }

  const choice = prompt(`Enter the playlist number:\n${playlists.map((p, i) => `${i + 1}. ${p.name}`).join("\n")}`);
  if (choice === null) return;
  const index = Number(choice) - 1;
  if (!Number.isInteger(index) || !playlists[index]) {
    showStatus("That playlist number is not valid.", "error");
    return;
  }

  const playlist = playlists[index];
  if (playlist.songs.some((item) => String(item.id) === String(song.id))) {
    showStatus("This song is already in that playlist.", "error");
    return;
  }
  playlist.songs.push(song);
  saveStorage();
  renderPlaylistNavigation();
  showStatus(`Added "${song.name}" to ${playlist.name}.`, "success");
}

function loadHomeSongs() {
  currentView = "home";
  setActiveNav("homeNav");
  searchInput.value = "";
  pageHeading.textContent = "Good Evening";
  sectionTitle.textContent = "Made For You";
  sectionEyebrow.textContent = "DISCOVER MUSIC";
  searchSongs("global hits");
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  searchSongs(searchInput.value);
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  const query = searchInput.value.trim();
  if (query.length >= 2) searchTimer = setTimeout(() => searchSongs(query), 700);
});

$("quickSearches").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-query]");
  if (!button) return;
  searchInput.value = button.dataset.query;
  searchSongs(button.dataset.query);
});

$("homeNav").addEventListener("click", loadHomeSongs);
$("homeNav").addEventListener("keydown", (event) => { if (event.key === "Enter") loadHomeSongs(); });
$("searchNav").addEventListener("click", () => {
  setActiveNav("searchNav");
  searchInput.focus();
  searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
});
$("searchNav").addEventListener("keydown", (event) => { if (event.key === "Enter") searchInput.focus(); });
$("libraryNav").addEventListener("click", () => {
  currentView = "favourites";
  setActiveNav("libraryNav");
  renderCollection(favourites, "Your Favourites", "SAVED MUSIC");
});

$("createPlaylistBtn").addEventListener("click", () => {
  playlistNameInput.value = "";
  playlistDialog.showModal();
  playlistNameInput.focus();
});

$("playlistForm").addEventListener("submit", (event) => {
  event.preventDefault();
  createPlaylist(playlistNameInput.value);
  playlistDialog.close();
});

$("cancelPlaylistBtn").addEventListener("click", () => playlistDialog.close());
$("favoriteCurrentBtn").addEventListener("click", () => {
  const song = songs[currentSongIndex];
  if (song) toggleFavourite(song);
  else showStatus("Choose a song first.", "error");
});
$("addToPlaylistBtn").addEventListener("click", addCurrentSongToPlaylist);

playBtn.addEventListener("click", () => isPlaying ? pauseSong() : playSong());
nextBtn.addEventListener("click", () => playRelative(1));
prevBtn.addEventListener("click", () => playRelative(-1));

audio.addEventListener("timeupdate", () => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  progress.value = (audio.currentTime / audio.duration) * 100;
  $("currentTime").textContent = formatTime(audio.currentTime);
  $("duration").textContent = formatTime(audio.duration);
});
audio.addEventListener("loadedmetadata", () => { $("duration").textContent = formatTime(audio.duration); });
progress.addEventListener("input", () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = (Number(progress.value) / 100) * audio.duration;
});
volume.addEventListener("input", () => { audio.volume = Number(volume.value); });
audio.addEventListener("play", () => { isPlaying = true; updatePlayButton(); });
audio.addEventListener("pause", () => { isPlaying = false; updatePlayButton(); });
audio.addEventListener("ended", () => playRelative(1));
audio.addEventListener("error", () => {
  if (audio.src) showStatus("There was a problem playing this preview. Try another track.", "error");
});

loadMoreBtn.addEventListener("click", () => {
  if (currentQuery) searchSongs(currentQuery, true);
});

audio.volume = Number(volume.value);
renderPlaylistNavigation();
loadHomeSongs();
