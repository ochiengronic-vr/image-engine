/* ============================================
   ROCKY IMAGE SEARCH ENGINE
   Upgraded JavaScript with Dark & Light Mode
============================================ */

/* ============================================
   1. API CONFIGURATION
============================================ */

const API_KEY = "58605464-c7fd5071a3b0265aa4fa9ec50";
const API_URL = "https://pixabay.com/api/";
const IMAGES_PER_PAGE = 20;

/* ============================================
   2. SELECT HTML ELEMENTS
============================================ */

const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const searchBtn = document.getElementById("search-btn");
const searchMessage = document.getElementById("search-message");
const imageResults = document.getElementById("image-results");
const loadMoreBtn = document.getElementById("load-more-btn");
const loader = document.getElementById("loader");

const filterType = document.getElementById("filter-type");
const filterOrientation = document.getElementById("filter-orientation");
const filterOrder = document.getElementById("filter-order");
const tagButtons = document.querySelectorAll(".tag-btn");

const scrollTopBtn = document.getElementById("scroll-top-btn");

const imageModal = document.getElementById("image-modal");
const modalLoader = document.getElementById("modal-loader");
const previewImage = document.getElementById("preview-image");
const previewPhotographer = document.getElementById("preview-photographer");
const previewStats = document.getElementById("preview-stats");
const previewTags = document.getElementById("preview-tags");
const originalImageLink = document.getElementById("original-image-link");
const downloadImageBtn = document.getElementById("download-image");
const downloadStatus = document.getElementById("download-status");
const closeModalBtn = document.getElementById("close-modal");

const themeToggle = document.getElementById("theme-toggle");
const themeText = document.getElementById("theme-text");

/* ============================================
   3. APPLICATION STATE
============================================ */

let currentKeyword = "";
let currentPage = 1;
let totalImages = 0;
let isLoading = false;
let controller = null;
let latestRequestId = 0;
let activePreviewImage = null;

/* ============================================
   4. HELPER UTILITIES
============================================ */

function isSafeHttpUrl(url) {
    if (typeof url !== "string" || !url.trim()) {
        return false;
    }
    try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
        return false;
    }
}

function setStatusMessage(text, isError = false) {
    searchMessage.textContent = text;
    searchMessage.classList.toggle("is-error", isError);
}

function updateActiveTag(keyword) {
    const normalized = keyword.trim().toLowerCase();
    tagButtons.forEach((btn) => {
        const query = (btn.dataset.query || "").toLowerCase();
        btn.classList.toggle("active", query === normalized);
    });
}

function formatNumber(num) {
    return Number(num || 0).toLocaleString();
}

/* ============================================
   5. LOADING STATE MANAGEMENT
============================================ */

function setLoading(loading, isPagination = false) {
    isLoading = loading;
    loader.hidden = !loading;
    searchBtn.disabled = loading;
    loadMoreBtn.disabled = loading;
    loadMoreBtn.textContent =
        loading && isPagination
            ? "Loading..."
            : "Load More Images";
}

/* ============================================
   6. UPDATE SEARCH MESSAGE
============================================ */

function updateSearchMessage() {
    const displayedImages = imageResults.children.length;

    if (displayedImages === 0) {
        setStatusMessage("No images could be displayed.");
        return;
    }

    setStatusMessage(
        `Showing ${displayedImages} of ${formatNumber(totalImages)} images for "${currentKeyword}"`
    );
}

/* ============================================
   7. SEARCH IMAGES
============================================ */

async function searchImages(keyword, newSearch = true) {
    const searchTerm = newSearch ? keyword.trim() : currentKeyword;

    if (!searchTerm) {
        setStatusMessage("Please enter a search keyword.", true);
        return;
    }

    // Prevent duplicate pagination requests
    if (!newSearch && isLoading) {
        return;
    }

    const requestId = ++latestRequestId;

    // Cancel any previous in-flight request when starting a new search
    if (newSearch && controller) {
        controller.abort();
    }

    if (newSearch) {
        currentKeyword = searchTerm;
        currentPage = 1;
        totalImages = 0;
        imageResults.replaceChildren();
        loadMoreBtn.hidden = true;
        updateActiveTag(searchTerm);
    }

    const pageToFetch = currentPage;
    const requestController = new AbortController();
    controller = requestController;

    setLoading(true, !newSearch);
    setStatusMessage("Searching for images...");

    try {
        const params = new URLSearchParams({
            key: API_KEY,
            q: searchTerm,
            image_type: filterType.value,
            orientation: filterOrientation.value,
            order: filterOrder.value,
            per_page: String(IMAGES_PER_PAGE),
            page: String(pageToFetch),
            safesearch: "true"
        });

        const url = `${API_URL}?${params.toString()}`;
        const response = await fetch(url, { signal: requestController.signal });

        if (requestId !== latestRequestId) {
            return;
        }

        // Check HTTP status before parsing JSON (handles text/HTML error bodies cleanly)
        if (!response.ok) {
            const errorText = await response.text().catch(() => "");
            throw new Error(errorText || `HTTP error: ${response.status}`);
        }

        const data = await response.json();

        if (requestId !== latestRequestId) {
            return;
        }

        if (!data || data.error || !Array.isArray(data.hits)) {
            throw new Error(data?.error || "Invalid Pixabay API response.");
        }

        if (data.hits.length === 0) {
            loadMoreBtn.hidden = true;
            setStatusMessage(
                pageToFetch === 1
                    ? "No images found. Try another keyword or filter."
                    : "No more images available."
            );
            return;
        }

        totalImages = Number(data.totalHits) || 0;
        displayImages(data.hits);
        currentPage = pageToFetch + 1;
        updateSearchMessage();

        const displayedImages = imageResults.children.length;
        loadMoreBtn.hidden =
            displayedImages >= totalImages ||
            data.hits.length < IMAGES_PER_PAGE;
    } catch (error) {
        if (requestId !== latestRequestId || error.name === "AbortError") {
            return;
        }

        console.error("Image Search Error:", error);
        setStatusMessage(
            "Unable to load images. Please check your internet connection and try again.",
            true
        );

        loadMoreBtn.hidden = !(
            pageToFetch > 1 && imageResults.children.length > 0
        );
    } finally {
        if (requestId === latestRequestId) {
            setLoading(false);
            if (controller === requestController) {
                controller = null;
            }
        }
    }
}

/* ============================================
   8. DISPLAY IMAGE GALLERY
============================================ */

function displayImages(images) {
    const fragment = document.createDocumentFragment();

    images.forEach((image) => {
        if (!image || !isSafeHttpUrl(image.webformatURL)) {
            return;
        }

        const photographerName = image.user || "Unknown photographer";

        const card = document.createElement("div");
        card.classList.add("image-card");
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");
        card.setAttribute("aria-haspopup", "dialog");
        card.setAttribute("aria-label", `View photo by ${photographerName}`);

        const img = document.createElement("img");
        img.src = image.webformatURL;
        img.alt = image.tags
            ? `${image.tags} — photo by ${photographerName}`
            : `Photo by ${photographerName}`;
        img.loading = "lazy";
        img.decoding = "async";

        img.addEventListener("error", () => {
            card.remove();
            if (currentKeyword) {
                updateSearchMessage();
            }
        });

        const info = document.createElement("div");
        info.classList.add("image-info");

        const photographer = document.createElement("p");
        photographer.textContent = `By ${photographerName}`;

        const likes = document.createElement("span");
        likes.classList.add("image-likes");
        likes.textContent = `♥ ${formatNumber(image.likes)}`;
        likes.setAttribute("aria-label", `${formatNumber(image.likes)} likes`);

        info.append(photographer, likes);
        card.append(img, info);

        card.addEventListener("click", () => openImagePreview(image));
        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openImagePreview(image);
            }
        });

        fragment.appendChild(card);
    });

    imageResults.appendChild(fragment);
}

/* ============================================
   9. IMAGE PREVIEW MODAL
============================================ */

function openImagePreview(image) {
    const previewUrl = isSafeHttpUrl(image?.largeImageURL)
        ? image.largeImageURL
        : isSafeHttpUrl(image?.webformatURL)
            ? image.webformatURL
            : null;

    if (!previewUrl) {
        return;
    }

    activePreviewImage = image;
    downloadStatus.textContent = "";
    downloadImageBtn.disabled = false;
    downloadImageBtn.textContent = "Download Image";

    modalLoader.hidden = false;
    previewImage.onload = () => {
        modalLoader.hidden = true;
    };
    previewImage.onerror = () => {
        modalLoader.hidden = true;
        downloadStatus.textContent = "Failed to load high-resolution preview.";
    };

    const photographerName = image.user || "Unknown photographer";
    previewImage.src = previewUrl;
    previewImage.alt = image.tags
        ? `${image.tags} — photo by ${photographerName}`
        : `Photo by ${photographerName}`;

    previewPhotographer.textContent = `Photographer: ${photographerName}`;

    const statsParts = [];
    if (image.imageWidth && image.imageHeight) {
        statsParts.push(`${image.imageWidth} × ${image.imageHeight}`);
    }
    if (typeof image.likes === "number") {
        statsParts.push(`${formatNumber(image.likes)} likes`);
    }
    if (typeof image.views === "number") {
        statsParts.push(`${formatNumber(image.views)} views`);
    }
    previewStats.textContent = statsParts.join("  •  ");
    previewTags.textContent = image.tags ? `Tags: ${image.tags}` : "";

    if (isSafeHttpUrl(image.pageURL)) {
        originalImageLink.href = image.pageURL;
        originalImageLink.hidden = false;
    } else {
        originalImageLink.href = "#";
        originalImageLink.hidden = true;
    }

    if (!imageModal.open) {
        imageModal.showModal();
    }
}

function closeImagePreview() {
    if (imageModal.open) {
        imageModal.close();
    }
}

closeModalBtn.addEventListener("click", closeImagePreview);

// Only close when clicking the dialog backdrop outside .modal-content
imageModal.addEventListener("click", (event) => {
    if (event.target === imageModal) {
        closeImagePreview();
    }
});

imageModal.addEventListener("close", () => {
    activePreviewImage = null;
    modalLoader.hidden = true;
    previewImage.onload = null;
    previewImage.onerror = null;
    previewImage.removeAttribute("src");
    previewImage.alt = "";
    previewPhotographer.textContent = "";
    previewStats.textContent = "";
    previewTags.textContent = "";
    downloadStatus.textContent = "";
    originalImageLink.href = "#";
});

/* ============================================
   10. DOWNLOAD IMAGE
============================================ */

downloadImageBtn.addEventListener("click", async () => {
    const imageUrl =
        activePreviewImage?.largeImageURL ||
        activePreviewImage?.webformatURL;

    if (!isSafeHttpUrl(imageUrl)) {
        downloadStatus.textContent = "Download URL is unavailable.";
        return;
    }

    downloadImageBtn.disabled = true;
    downloadImageBtn.textContent = "Downloading...";
    downloadStatus.textContent = "";

    try {
        const response = await fetch(imageUrl);
        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const safeName = (activePreviewImage.tags || "rocky-image")
            .split(",")[0]
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "rocky-image";
        const ext = blob.type.includes("png")
            ? "png"
            : blob.type.includes("webp")
                ? "webp"
                : "jpg";

        link.href = objectUrl;
        link.download = `${safeName}-${activePreviewImage.id || Date.now()}.${ext}`;
        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        downloadStatus.textContent = "Download started!";
    } catch (error) {
        console.error("Download error:", error);
        downloadStatus.textContent =
            "Direct download was blocked. Opening image in a new tab instead.";
        window.open(imageUrl, "_blank", "noopener,noreferrer");
    } finally {
        downloadImageBtn.disabled = false;
        downloadImageBtn.textContent = "Download Image";
    }
});

/* ============================================
   11. EVENT LISTENERS (SEARCH, FILTERS, TAGS)
============================================ */

loadMoreBtn.addEventListener("click", () => {
    if (!isLoading && currentKeyword) {
        searchImages(currentKeyword, false);
    }
});

searchForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const keyword = searchInput.value.trim();
    if (!keyword) {
        setStatusMessage("Please enter a search keyword.", true);
        searchInput.focus();
        return;
    }

    searchImages(keyword, true);
});

// Re-run search automatically when filters change
[filterType, filterOrientation, filterOrder].forEach((select) => {
    select.addEventListener("change", () => {
        if (currentKeyword) {
            searchImages(currentKeyword, true);
        }
    });
});

// Quick category buttons
tagButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        const query = btn.dataset.query || "";
        if (!query) {
            return;
        }
        searchInput.value = query;
        searchImages(query, true);
    });
});

// Scroll-to-top button
window.addEventListener(
    "scroll",
    () => {
        scrollTopBtn.hidden = window.scrollY < 450;
    },
    { passive: true }
);

scrollTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
});

/* ============================================
   12. DARK AND LIGHT MODE
============================================ */

function updateThemeButton() {
    const isDark = document.documentElement.classList.contains("dark-mode");

    themeText.textContent = isDark ? "Light Mode" : "Dark Mode";
    themeToggle.setAttribute("aria-pressed", String(isDark));
    themeToggle.setAttribute(
        "aria-label",
        isDark ? "Switch to light mode" : "Switch to dark mode"
    );
}

themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark-mode");
    try {
        localStorage.setItem("theme", isDark ? "dark" : "light");
    } catch {
        // Ignore storage errors (e.g., private browsing restrictions)
    }
    updateThemeButton();
});

// Sync with OS theme changes only if user hasn't picked a preference
if (window.matchMedia) {
    window
        .matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", (event) => {
            try {
                if (localStorage.getItem("theme")) {
                    return;
                }
            } catch {
                // Ignore storage errors
            }
            document.documentElement.classList.toggle("dark-mode", event.matches);
            updateThemeButton();
        });
}

updateThemeButton();

/* ============================================
   13. INITIAL APPLICATION STATE
============================================ */

loader.hidden = true;
loadMoreBtn.hidden = true;
loadMoreBtn.disabled = false;
searchBtn.disabled = false;
setStatusMessage("Enter a keyword or pick a category to explore images.");