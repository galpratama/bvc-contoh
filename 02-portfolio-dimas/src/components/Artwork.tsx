// Gambar abstrak pengganti selama foto/screenshot asli belum ada.
// Murni CSS (tanpa file gambar): gradient berlapis + pola grid halus + teks besar.

const palettes = [
  "from-blue-600 via-blue-500 to-cyan-400",
  "from-indigo-600 via-blue-600 to-sky-400",
  "from-sky-600 via-blue-500 to-indigo-500",
  "from-blue-700 via-indigo-500 to-cyan-500",
];

export function Artwork({
  label,
  variant = 0,
  size = "md",
}: {
  label: string;
  variant?: number;
  size?: "md" | "lg";
}) {
  return (
    // Dekoratif: nama proyek/pemilik sudah ada sebagai teks di dekatnya.
    <div
      aria-hidden
      className={`absolute inset-0 overflow-hidden bg-linear-to-br ${palettes[variant % palettes.length]}`}
    >
      {/* bercak cahaya */}
      <div className="absolute -top-1/4 -right-1/4 h-3/4 w-3/4 rounded-full bg-white/25 blur-3xl" />
      <div className="absolute -bottom-1/3 -left-1/4 h-3/4 w-3/4 rounded-full bg-bg/50 blur-3xl" />
      {/* pola grid tipis */}
      <div
        className="absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
      />
      <div className="absolute inset-0 flex items-center justify-center p-6">
        <span
          className={`text-center font-extrabold tracking-tight text-white drop-shadow-[0_4px_24px_rgb(0_0_0/0.25)] ${
            size === "lg" ? "text-8xl sm:text-9xl" : "text-3xl sm:text-4xl"
          }`}
        >
          {label}
        </span>
      </div>
    </div>
  );
}
