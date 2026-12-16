document.documentElement.classList.add("js");

// Tahun di footer
document.getElementById("year").textContent = new Date().getFullYear();

// Nav: background saat discroll
const nav = document.getElementById("nav");
const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 20);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// Nav: menu mobile
const toggle = document.getElementById("navToggle");
const links = document.getElementById("navLinks");

const setMenu = (open) => {
  links.classList.toggle("is-open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
  document.body.style.overflow = open ? "hidden" : "";
};

toggle.addEventListener("click", () => setMenu(!links.classList.contains("is-open")));
links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
document.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

// Animasi muncul saat scroll
const revealEls = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("is-visible"));
}

// Form kontak: validasi sederhana di sisi klien
const form = document.getElementById("contactForm");
const success = document.getElementById("formSuccess");

const rules = {
  name: (v) => (v.trim().length >= 2 ? "" : "Nama minimal 2 karakter."),
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? "" : "Format email belum benar."),
  message: (v) => (v.trim().length >= 10 ? "" : "Pesan minimal 10 karakter."),
};

const validateField = (input) => {
  const msg = rules[input.name](input.value);
  const field = input.closest(".field");
  field.classList.toggle("has-error", Boolean(msg));
  field.querySelector(".field__error").textContent = msg;
  input.setAttribute("aria-invalid", String(Boolean(msg)));
  return !msg;
};

form.querySelectorAll("input, textarea").forEach((input) => {
  input.addEventListener("blur", () => validateField(input));
  input.addEventListener("input", () => {
    if (input.closest(".field").classList.contains("has-error")) validateField(input);
  });
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  success.textContent = "";

  const inputs = [...form.querySelectorAll("input, textarea")];
  const valid = inputs.map(validateField).every(Boolean);
  if (!valid) {
    inputs.find((i) => i.getAttribute("aria-invalid") === "true")?.focus();
    return;
  }

  // TODO: sambungkan ke backend / layanan form (mis. Formspree, Resend, dll.)
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "Mengirim...";

  setTimeout(() => {
    btn.disabled = false;
    btn.textContent = "Kirim Pesan";
    success.textContent = `Makasih, ${form.elements.namedItem("name").value.trim().split(" ")[0]}! Pesan kamu sudah terkirim. 🙌`;
    form.reset();
  }, 900);
});
