const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---- Lenis smooth scroll + anchor navigation ---- */
let lenis = null;
if (!reduceMotion && window.Lenis) {
  lenis = new window.Lenis({ duration: 1.15, smoothWheel: true });
  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);
}

document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener("click", (e) => {
    const id = a.getAttribute("href").slice(1);
    const target = id ? document.getElementById(id) : document.body;
    if (!target) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { offset: -8 });
    else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  });
});

/* ---- "Request a session" / "Discuss this" links pre-fill the enquiry ---- */
const messageBox = document.getElementById("c-msg");
document.querySelectorAll("[data-prefill]").forEach((a) => {
  a.addEventListener("click", () => {
    if (!messageBox) return;
    messageBox.value = a.dataset.prefill;
    messageBox.classList.remove("is-invalid");
    setTimeout(() => {
      messageBox.focus({ preventScroll: true });
      messageBox.setSelectionRange(messageBox.value.length, messageBox.value.length);
    }, 1200);
  });
});

/* ---- Restrained scroll reveals ---- */
const revealTargets = document.querySelectorAll(".reveal");
if (revealTargets.length) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );
  revealTargets.forEach((el) => revealObserver.observe(el));
}

/* ---- Videos: play only while visible, with a Pause/Play toggle the visitor controls ---- */
function ensureSource(video) {
  const source = video.querySelector("source[data-src]");
  if (source && !source.getAttribute("src")) {
    source.src = source.dataset.src;
    video.load();
  }
}

function attachToggle(video, host) {
  if (!host) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "vid-toggle";
  const sync = () => {
    const playing = !video.paused;
    btn.textContent = playing ? "Pause" : "Play";
    btn.setAttribute("aria-label", playing ? "Pause video" : "Play video");
  };
  btn.addEventListener("click", () => {
    if (video.paused) {
      delete video.dataset.userPaused;
      ensureSource(video);
      video.play().catch(() => {});
    } else {
      // remembered, so scrolling back into view doesn't override the visitor's choice
      video.dataset.userPaused = "1";
      video.pause();
    }
  });
  video.addEventListener("play", sync);
  video.addEventListener("pause", sync);
  host.appendChild(btn);
  sync();
}

const videoObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach(({ target: video, isIntersecting }) => {
      if (isIntersecting) {
        if (reduceMotion || video.dataset.userPaused) return;
        ensureSource(video);
        video.muted = true;
        video.play().catch(() => {});
      } else if (!video.paused) {
        video.pause();
      }
    });
  },
  { rootMargin: "20% 0px" }
);
document.querySelectorAll("video.bg-video, video.inline-video").forEach((video) => {
  attachToggle(video, video.closest(".screen, section"));
  videoObserver.observe(video);
});

/* ---- Dashboard demo: silent preview loop in view, button plays the voice-over cut ---- */
document.querySelectorAll(".demo-screen").forEach((screen) => {
  const video = screen.querySelector("video");
  const btn = screen.querySelector(".demo-play");
  const label = btn.querySelector("span");
  let loaded = false;
  const load = () => {
    if (loaded) return;
    loaded = true;
    const small = window.matchMedia("(max-width: 780px)").matches;
    video.src = small ? video.dataset.srcMobile : video.dataset.src;
  };
  const preview = () => {
    screen.classList.remove("is-playing");
    video.controls = false;
    video.muted = true;
    video.loop = true;
    if (!reduceMotion) video.play().catch(() => {});
  };
  new IntersectionObserver(
    (entries) => {
      entries.forEach(({ isIntersecting }) => {
        if (isIntersecting) {
          load();
          if (!screen.classList.contains("is-playing")) preview();
        } else if (!video.paused) {
          video.pause();
        }
      });
    },
    { rootMargin: "25% 0px" }
  ).observe(screen);
  btn.addEventListener("click", () => {
    load();
    screen.classList.add("is-playing");
    video.loop = false;
    video.muted = false;
    video.controls = true;
    video.currentTime = 0;
    video.play().catch(() => {});
  });
  video.addEventListener("ended", () => {
    if (!screen.classList.contains("is-playing")) return;
    label.textContent = "Watch again with voice-over";
    video.currentTime = 0;
    preview();
  });
});

/* ---- Contact form: validate, then deliver to the inbox via Web3Forms ---- */
const FORM_ENDPOINT = "https://api.web3forms.com/submit";
// Web3Forms access keys are public by design; this one delivers to the owner's Gmail.
const WEB3FORMS_KEY = "a40c4005-17b1-4bb3-a30a-9642271900d2";
const form = document.getElementById("enquiry-form");
const note = document.getElementById("enquiry-note");
if (form && note) {
  const sendBtn = form.querySelector("button[type=submit]");
  const errors = {
    name: "Please enter your name.",
    email: "Please enter a valid email address.",
    message: "Please tell us a little about what you need.",
  };
  const setNote = (text, isError) => {
    note.textContent = text;
    note.classList.toggle("is-error", !!isError);
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let firstError = "";
    form.querySelectorAll("[required]").forEach((f) => {
      const v = f.value.trim();
      const bad = !v || (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
      f.classList.toggle("is-invalid", bad);
      if (bad) f.setAttribute("aria-invalid", "true");
      else f.removeAttribute("aria-invalid");
      if (bad && !firstError) firstError = errors[f.name];
    });
    if (firstError) {
      setNote(firstError, true);
      return;
    }

    const d = new FormData(form);
    if (d.get("_honey")) return;
    const payload = {
      access_key: WEB3FORMS_KEY,
      subject: `New enquiry from ${d.get("name")} (Build Alpha website)`,
      from_name: "Build Alpha Analytics website",
      replyto: d.get("email"),
      name: d.get("name"),
      email: d.get("email"),
      company: d.get("company") || "-",
      message: d.get("message"),
    };

    const label = sendBtn.textContent;
    sendBtn.disabled = true;
    sendBtn.textContent = "Sending…";
    setNote("");
    // FormSubmit can take 10s+ to answer; tell the visitor it is still working
    const slowTimer = setTimeout(() => { sendBtn.textContent = "Still sending…"; }, 8000);

    sendEnquiry(payload)
      .then((res) => {
        if (res.ok) {
          form.reset();
          setNote(`Thank you. Your enquiry has been sent, and we will reply to ${payload.email} soon.`);
          return;
        }
        console.warn("Enquiry not sent:", res.reason);
        setNote(`Sorry, that did not send (${res.reason}). `, true);
        const a = document.createElement("a");
        a.href =
          "mailto:work@buildalphaanalytics.com?subject=" + encodeURIComponent(`Enquiry from ${payload.name}`) +
          "&body=" + encodeURIComponent(`Name: ${payload.name}\nEmail: ${payload.email}\nCompany: ${payload.company}\n\n${payload.message}`);
        a.textContent = "Email us directly instead.";
        note.appendChild(a);
      })
      .finally(() => {
        clearTimeout(slowTimer);
        sendBtn.disabled = false;
        sendBtn.textContent = label;
      });
  });

  // One POST with a 30s cap; retried once when the service is slow, down or rate-limiting.
  // A clear refusal from the service (e.g. bad key or spam check) is not retried.
  async function sendEnquiry(payload) {
    let reason = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(FORM_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        });
        const body = await r.json().catch(() => ({}));
        if (r.ok && String(body.success) === "true") return { ok: true };
        reason = body.message || `the form service returned an error (${r.status})`;
        if (r.ok) break;
      } catch (err) {
        reason = err.name === "AbortError"
          ? "the form service took too long to respond"
          : "the form service could not be reached";
      } finally {
        clearTimeout(timer);
      }
      if (attempt === 1) await new Promise((res) => setTimeout(res, 1500));
    }
    return { ok: false, reason };
  }

  form.addEventListener("input", (e) => {
    e.target.classList.remove("is-invalid");
    e.target.removeAttribute("aria-invalid");
  });
}
