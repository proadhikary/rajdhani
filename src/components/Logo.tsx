export function Logo({ className = '' }: { className?: string }) {
  return <img src="/logo.png" alt="Rajdhani | Chatkare Food, IIT Delhi" className={`select-none ${className}`} draggable={false} />
}
