/** A soft silhouette that breathes while the 3D body gets ready, then dissolves into it. */
export default function FigureWait({ gone = false }: { gone?: boolean }) {
  return (
    <div className={`h3-wait ${gone ? 'gone' : ''}`} aria-hidden={gone}>
      <svg viewBox="0 0 100 220" role="img" aria-label="Getting the figure ready">
        <circle cx="50" cy="20" r="13" />
        <path d="M50 36c-9 0-13 3-17 6-9 2-15 6-17 13l-8 40c-1 4 4 6 6 2l9-33 3 25-4 52 4 64c0 5 9 5 9 0l6-58h2l6 58c0 5 9 5 9 0l4-64-4-52 3-25 9 33c2 4 7 2 6-2l-8-40c-2-7-8-11-17-13-4-3-8-6-17-6z" />
      </svg>
    </div>
  );
}
