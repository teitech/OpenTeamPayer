"use client";

export function ThemeToggle() {
  return (
    <button
      type="button"
      className="btn btn-ghost w-full !px-2"
      aria-label="Zwischen dunklem und hellem Design wechseln"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        localStorage.setItem("theme", dark ? "dark" : "light");
      }}
    >
      ◐ Design
    </button>
  );
}
