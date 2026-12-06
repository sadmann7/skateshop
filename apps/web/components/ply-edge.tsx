import { cn } from "@skateshop/ui/lib/utils";

const plies = [
  "bg-maple",
  "bg-cobalt",
  "bg-maple",
  "bg-coping",
  "bg-maple",
  "bg-foreground",
  "bg-maple",
];

export function PlyEdge({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col", className)}>
      {plies.map((ply, index) => (
        <span key={index} className={cn("flex-1", ply)} />
      ))}
    </div>
  );
}
