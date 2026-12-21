import { memo } from "react";
type Point = [number, number];

// A seeded mid-point displacement keeps the same crags on every render.
const Ridge = memo(function Ridge() {
  let seed = 647;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function ridge(pts: Point[], jitter: number, depth: number): Point[] {
    if (!depth) return pts;
    const out: Point[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i - 1],
        [x1, y1] = pts[i];
      out.push(
        [(x + x1) / 2 + (random() - 0.5) * jitter * 0.35, (y + y1) / 2 + (random() - 0.52) * jitter],
        pts[i],
      );
    }
    return ridge(out, jitter * 0.59, depth - 1);
  }
  function shape(points: Point[], jitter = 9, depth = 4) {
    return (
      "M" +
      ridge(points, jitter, depth)
        .map(([x, y]) => Math.round(x * 10) / 10 + "," + Math.round(y * 10) / 10)
        .join(" ") +
      "Z"
    );
  }
  function rock(points: Point[], fill: string, base: number) {
    return <path fill={fill} d={shape([...points, [points.at(-1)![0], base], [points[0][0], base]], 11)} />;
  }
  const facets: [string, Point[]][] = [
    [
      "#d4e5ae",
      [
        [564, 74],
        [540, 106],
        [531, 106],
        [502, 143],
        [497, 140],
        [464, 174],
        [423, 199],
        [430, 186],
        [386, 234],
        [305, 261],
        [407, 167],
        [426, 166],
        [485, 127],
        [517, 116],
      ],
    ],
    [
      "#90aa87",
      [
        [559, 84],
        [547, 147],
        [529, 150],
        [500, 192],
        [475, 193],
        [425, 238],
        [449, 196],
        [502, 145],
      ],
    ],
    [
      "#adc498",
      [
        [568, 77],
        [578, 85],
        [589, 117],
        [622, 150],
        [589, 132],
        [580, 103],
      ],
    ],
    [
      "#577467",
      [
        [561, 95],
        [569, 110],
        [560, 165],
        [543, 186],
        [508, 236],
        [464, 257],
        [519, 182],
      ],
    ],
    [
      "#607d6b",
      [
        [589, 137],
        [622, 159],
        [633, 153],
        [685, 199],
        [723, 241],
        [665, 207],
        [623, 182],
      ],
    ],
    [
      "#9eb699",
      [
        [460, 167],
        [420, 220],
        [341, 265],
        [359, 240],
        [422, 185],
      ],
    ],
    [
      "#d1deb1",
      [
        [672, 179],
        [698, 148],
        [727, 140],
        [767, 92],
        [783, 87],
        [838, 14],
        [829, 61],
        [788, 125],
        [766, 126],
        [736, 164],
      ],
    ],
    [
      "#90a586",
      [
        [777, 118],
        [754, 160],
        [736, 168],
        [723, 194],
        [664, 237],
        [699, 191],
      ],
    ],
    [
      "#556b60",
      [
        [829, 61],
        [819, 148],
        [796, 152],
        [755, 222],
        [715, 227],
        [754, 184],
        [786, 120],
      ],
    ],
    [
      "#668471",
      [
        [405, 168],
        [380, 181],
        [362, 213],
        [335, 226],
        [292, 251],
        [336, 198],
      ],
    ],
  ];
  const mountain: Point[] = [
    [20, 328],
    [227, 245],
    [273, 228],
    [331, 192],
    [375, 177],
    [404, 166],
    [426, 166],
    [488, 129],
    [519, 115],
    [565, 72],
    [579, 85],
    [593, 117],
    [622, 147],
    [634, 145],
    [671, 182],
    [727, 142],
    [768, 90],
    [787, 84],
    [841, 4],
  ];
  return (
    <svg aria-hidden className="ridge" viewBox="0 0 810 340" preserveAspectRatio="xMaxYMid slice">
      <defs>
        <linearGradient id="dawn" x1="0" x2="0.2" y1="0" y2="1">
          <stop stopColor="#1c3735" />
          <stop offset=".48" stopColor="#779586" />
          <stop offset="1" stopColor="#d5df9b" />
        </linearGradient>
        <linearGradient id="sun" x2=".25" y2="1">
          <stop stopColor="#efffb5" />
          <stop offset="1" stopColor="#c1f65e" />
        </linearGradient>
        <linearGradient id="shadow" x2="1" y2="0">
          <stop stopColor="#18221e" />
          <stop offset=".26" stopColor="#18221e" stopOpacity=".88" />
          <stop offset=".62" stopColor="#18221e" stopOpacity="0" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves={3} stitchTiles="stitch" />
        </filter>
        <clipPath id="face">
          <path d={shape([...mountain, [840, 400], [0, 400]], 9, 5)} />
        </clipPath>
      </defs>
      <path fill="url(#dawn)" d="M0 0H810V340H0Z" />
      <circle fill="url(#sun)" cx="630" cy="129" r="93" />
      {[107, 121, 135].map((r) => (
        <circle
          key={r}
          cx="630"
          cy="129"
          r={r}
          fill="none"
          stroke="#e5ffb4"
          strokeOpacity=".19"
          strokeWidth=".8"
        />
      ))}
      {Array.from({ length: 42 }, (_, i) => (
        <circle
          key={i}
          fill="#efffe8"
          opacity=".55"
          cx={random() * 810}
          cy={random() * 130}
          r={random() * 0.95}
        />
      ))}
      {rock(
        [
          [80, 252],
          [310, 145],
          [339, 151],
          [430, 101],
          [462, 125],
          [483, 105],
          [539, 143],
          [613, 202],
          [710, 105],
          [726, 115],
          [818, 36],
        ],
        "#829f88",
        355,
      )}
      {rock(
        [
          [0, 320],
          [198, 216],
          [319, 158],
          [350, 138],
          [389, 189],
          [455, 147],
          [574, 176],
          [695, 141],
          [755, 75],
          [778, 103],
          [842, 74],
        ],
        "#597869",
        355,
      )}
      <g clipPath="url(#face)">
        <rect width="810" height="370" fill="#243e39" />
        {facets.map(([fill, p], i) => (
          <path key={i} fill={fill} d={shape(p, 6, 3)} />
        ))}
        {Array.from({ length: 125 }, (_, i) => {
          const x = 280 + random() * 580,
            y = 69 + random() * 165,
            l = random() * 70;
          const f = x > 565 && x < 680 ? 1 : -1;
          return (
            <path
              key={i}
              fill={i % 2 ? "#daf2bd" : "#132f2b"}
              opacity={0.15 + random() * 0.35}
              d={shape(
                [
                  [x, y],
                  [x + l * f * 0.37, y + l * 0.7],
                  [x + l * f, y + l * 1.1],
                  [x + f * l * 0.33, y + l * 0.57],
                ],
                2.8,
                2,
              )}
            />
          );
        })}
      </g>
      {rock(
        [
          [0, 265],
          [210, 175],
          [291, 203],
          [378, 219],
          [497, 280],
          [644, 317],
          [877, 255],
        ],
        "#273e34",
        425,
      )}
      {rock(
        [
          [0, 278],
          [232, 212],
          [392, 258],
          [464, 263],
          [549, 303],
          [642, 244],
          [769, 204],
          [852, 111],
        ],
        "#192d2b",
        428,
      )}
      {rock(
        [
          [0, 334],
          [270, 304],
          [438, 327],
          [547, 315],
          [672, 280],
          [726, 271],
          [845, 192],
        ],
        "#101f1d",
        445,
      )}
      {Array.from({ length: 92 }, (_, i) => {
        const x = 480 + random() * 346,
          y = 352 - (x - 480) * 0.3 + random() * 37 - 13,
          h = random() ** 2 * 68 + 8;
        return (
          <path
            key={i}
            fill="#101f1d"
            transform={"translate(" + x + " " + y + ") scale(" + h / 50 + ")"}
            d="M0 -50L-4 -31L-2 -32L-7 -19L-4 -20L-9 -5L-1 -9V0H1V-9L9 -5L4 -20L7 -19L2 -32L4 -31Z"
          />
        );
      })}
      <path
        fill="#fff"
        filter="url(#grain)"
        opacity=".195"
        style={{ mixBlendMode: "overlay" }}
        d="M0 0H810V340H0Z"
      />
      <path fill="url(#shadow)" d="M0 0H810V340H0Z" />
    </svg>
  );
});
export default Ridge;
