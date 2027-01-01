// The piles to choose between, card by card: face down ones show their backs.
import { Back } from "./Back";
import { imageFor } from "./images";
import { readPile } from "./pileLabels";
import { useMatch } from "./store";

export function PileChoice({ labels, onPick }: { labels: string[]; onPick(index: number): void }) {
  const { images, names } = useMatch();
  return (
    <div className="pile-choice">
      {labels.map((label, index) => {
        const pile = readPile(label, names);
        return (
          <section key={index}>
            <h3>
              Pile {index + 1}: {pile ? `${pile.count} ${pile.count === 1 ? "card" : "cards"}${pile.cards.length ? "" : ", face down"}` : label}
            </h3>
            <div className="choices">
              {pile && !pile.cards.length && Array.from({ length: pile.count }, (_, i) => <Back key={i} />)}
              {pile?.cards.map((name, i) => {
                const image = imageFor(images, name);
                return (
                  <div key={i} className="card" data-image={image} data-text={name}>
                    {image ? <img src={image} crossOrigin="anonymous" alt={name} /> : name}
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => onPick(index)}>
              Choose pile {index + 1}
            </button>
          </section>
        );
      })}
    </div>
  );
}
