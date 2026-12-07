export function SkeletonLines({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3 w-full max-w-md">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton h-12" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}
