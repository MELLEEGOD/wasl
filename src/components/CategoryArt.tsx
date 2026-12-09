import { useId } from "react";
export function CategoryArt({
  category,
}: {
  category: "dates" | "honey" | "craft" | "youth";
}) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 420 190"
      className="category-illustration"
      aria-hidden="true"
    >
      <defs>
        <pattern id={id} width="46" height="46" patternUnits="userSpaceOnUse">
          <path
            d="M0 40Q20 8 46 35M0 46Q20 14 46 41"
            fill="none"
            stroke="currentColor"
            strokeWidth=".6"
          />
        </pattern>
      </defs>
      <rect width="420" height="190" fill={`url(#${id})`} opacity=".24" />
      {category === "dates" ? (
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M212 167Q224 105 209 60M209 72Q174 26 135 76M209 72Q248 19 291 71M209 72Q185 19 165 28M209 72Q226 18 248 24M209 72Q159 54 143 104M209 72Q263 50 284 106" />
          <path
            d="M200 83q-16 31 0 36q12-15 0-36m21 0q15 31 0 36q-11-15 0-36"
            fill="currentColor"
          />
          <ellipse cx="214" cy="172" rx="80" ry="6" opacity=".16" />
        </g>
      ) : category === "honey" ? (
        <g fill="none" stroke="currentColor" strokeWidth="1.6">
          {[
            [210, 87],
            [169, 63],
            [251, 63],
            [169, 111],
            [251, 111],
          ].map(([x, y]) => (
            <path
              key={`${x}-${y}`}
              d={`M${x} ${y - 27}l24 14v27l-24 14-24-14v-27Z`}
            />
          ))}
          <path
            d="M210 38C196 60 198 69 210 69s14-9 0-31"
            fill="currentColor"
          />
          <path d="M136 168h148" />
        </g>
      ) : category === "craft" ? (
        <g fill="none" stroke="currentColor" strokeWidth="2">
          {[120, 150, 180, 210, 240, 270].map((x) => (
            <path key={x} d={`M${x} 20l45 75-45 75m-20-150 45 75-45 75`} />
          ))}
          <path d="M95 18h230v154H95Z" strokeWidth="1" />
          <path d="M85 30h250M85 160h250" strokeDasharray="2 5" />
        </g>
      ) : (
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m210 25 15 48 49 15-49 15-15 48-15-48-49-15 49-15Z" />
          <circle cx="210" cy="88" r="22" />
          <path d="M110 168Q210 95 310 168M120 173Q210 125 300 173" />
          <circle cx="287" cy="42" r="3" fill="currentColor" />
          <path d="M130 50v18m-9-9h18M294 112v16m-8-8h16" />
        </g>
      )}
    </svg>
  );
}
