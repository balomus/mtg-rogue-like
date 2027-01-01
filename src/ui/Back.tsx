// The back of a card. The picture is set in content/card-back.json and never kept in the repo.
import back from "../../content/card-back.json";

export function Back({ className = "" }: { className?: string }) {
  return (
    <div className={`card back ${className}`}>
      <img src={back.url} crossOrigin="anonymous" alt="" />
    </div>
  );
}
