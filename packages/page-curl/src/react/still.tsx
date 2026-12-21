// The still Book: what the viewer shows of a Book at a number of Pages shown, as plain HTML, drawn from the inputs the
// shader takes (the frame, the Board's and spine band's colours, the see-through mix). No three.js and no CSS file:
// its styles are inline, so a host can show it before the curl's code is in (the Switch's cube, the image under the
// canvas) and the swap between the two does not show.

import { useId, type CSSProperties, type ReactNode } from 'react';
import { DEFAULTS, type Params } from '../core/config';
import { COVER_CORNERS, COVER_SPINE, coverWidth, fillsPage, fitPage, openAt, type Box } from '../core/frame';
import { pickForDevice, type PageSource } from '../core/pick';

export type StillBookProps = {
  /** Page images in order, Cover first, as the curl takes them (`PageCurlProps.pages`). */
  pages: PageSource[];
  /** Each Page's blur placeholder, shown until its image is in. */
  blurs?: string[];
  /** The Pages shown: 0 = the Cover, the page count = the End card. */
  shown: number;
  layout?: Params['layout'];
  /** The Book's box, CSS px: the Book is placed in it as the curl places it (`fitPage`). */
  box: Box;
  /** A Page's width / height, the original image's. */
  aspect: number;
  /** The Cover's width / height, the original image's (`coverWidth`). */
  coverAspect: number;
  /** The Board's colour, a CSS colour (`PageCurlProps.board`). */
  board: string;
  /** The band along the Cover's spine, which the Board takes either side of the spine (`PageCurlProps.spine`). */
  spine?: { colour: string; width: number };
  /** The see-through mix, as the curl's params (`backWhite`, `backShade`). */
  params?: Partial<Pick<Params, 'backWhite' | 'backShade'>>;
  /** The End card, in the place of the Page after the last. */
  end: ReactNode;
};

/** The Board's faint grain; the shader draws its own (`board` in shaders.ts). */
const GRAIN =
  "url(\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .07 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

/** The Cover's spine edge, as the Shelf draws it and the shader copies it (`spineEdge` in shaders.ts). */
const SPINE_EDGE = 'linear-gradient(90deg, rgb(0 0 0 / 0.22), rgb(255 255 255 / 0.18) 55%, rgb(0 0 0 / 0.08))';

/** A linear-light value (0–1) as an sRGB channel (0–255). */
const srgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

const fullSize: CSSProperties = { width: '100%', height: '100%' };
/** A Page image as the viewer fits it ("contain"), with its blur placeholder behind until it is in. */
const imageStyle: CSSProperties = { display: 'block', ...fullSize, objectFit: 'contain', backgroundSize: 'cover' };

const url = (page: PageSource, longCss: number) => (typeof page === 'string' ? page : pickForDevice(page, longCss).url);

/**
 * A Page seen through its Sheet, mirrored, as the shader draws it: `mix(page, white, backWhite) × (1 − backShade)` in
 * linear light, here by an SVG filter, which computes in linear light too (an sRGB opacity did not match, #188).
 * Round a Page that does not fill its half, the shader's white through the same mix: `1 − backShade`. The filter's id
 * is its own: a host may keep several still Books mounted at once.
 */
function SeeThrough({
  white,
  shade,
  children,
}: {
  white: number;
  shade: number;
  children: (filter: string) => ReactNode;
}) {
  const id = useId();
  const fn = { type: 'linear', slope: (1 - white) * (1 - shade), intercept: white * (1 - shade) } as const;
  const paper = srgb(1 - shade);
  return (
    <div className="see-through" style={{ ...fullSize, background: `rgb(${paper} ${paper} ${paper})` }}>
      <svg aria-hidden width="0" height="0" style={{ position: 'absolute' }}>
        <filter id={id} colorInterpolationFilters="linearRGB">
          <feComponentTransfer>
            <feFuncR {...fn} />
            <feFuncG {...fn} />
            <feFuncB {...fn} />
          </feComponentTransfer>
        </filter>
      </svg>
      {children(`url(#${id})`)}
    </div>
  );
}

/**
 * The Book at `shown` Pages shown, placed in `box` as the curl places it: its root is the Board's outline, its
 * Pages in it, the Cover as the front Board, a Page with no back seen through its Sheet. Image URLs are the copies
 * the curl loads in this box, so a Page it has drawn or will draw comes from the cache.
 */
export function StillBook({
  pages,
  blurs,
  shown,
  layout = 'single',
  box,
  aspect,
  coverAspect,
  board: boardColour,
  spine: band,
  params,
  end,
}: StillBookProps) {
  const spread = layout === 'spread';
  const count = pages.length;
  const { left, right, seeThrough } = openAt(shown, count, spread);
  const { w, h, x, y, board, pageW, pageLong } = fitPage(aspect, box, spread);
  // the Cover: as tall as the Board's outline, the whole image across from the spine (#198), never short of the Board (#295)
  const coverW = coverWidth(h, board, coverAspect, pageW);
  // a Page as the curl's texture draws it: stretched when within 1% of the Page's shape; the Cover keeps "cover"
  const fill = (i: number) => {
    const p = pages[i]!;
    const v = typeof p === 'string' ? undefined : p[0];
    return v?.w && v.h && fillsPage(v.w / v.h, pageW / h) ? ('fill' as const) : undefined;
  };
  const page = (i: number, style?: CSSProperties) =>
    i < count ? (
      <img
        src={url(pages[i]!, pageLong)}
        alt=""
        style={{
          ...imageStyle,
          ...(blurs?.[i] && { backgroundImage: `url(${blurs[i]})` }),
          objectFit: fill(i) ?? 'contain',
          ...style,
        }}
      />
    ) : (
      <div style={fullSize}>{end}</div>
    );
  const { backWhite, backShade } = { ...DEFAULTS, ...params };
  // the Board's outline: the right half of a Spread until the Cover is turned (its back is the left half's Board, as
  // wide as the right one, #207)
  const from = !spread ? x : left === null ? x + w / 2 : x - board;
  const outline = { left: from, top: y - board, width: x + w + board - from, height: h + 2 * board };
  // the Board in its colour, and in the spine band's either side of the spine, as the shader draws it (#208)
  const spineAt = (spread ? x + w / 2 : x) - from;
  const colour = band
    ? `linear-gradient(to right, ${boardColour} ${spineAt - band.width * coverW}px, ${band.colour} ${spineAt - band.width * coverW}px ${spineAt + band.width * coverW}px, ${boardColour} ${spineAt + band.width * coverW}px)`
    : boardColour;
  const [atSpine, outside] = COVER_CORNERS;
  return (
    <div
      className="face-board"
      style={{
        position: 'absolute',
        ...outline,
        background: `${GRAIN}, ${colour}`,
        // none at the spine, as the shader draws it; an open Spread has none there either
        borderRadius: spread && left !== null ? outside : `0 ${outside}px ${outside}px 0`,
      }}
    >
      <div
        className="cube-page"
        style={{
          position: 'absolute',
          width: w,
          height: h,
          left: x - from,
          top: board,
          display: 'grid',
          gridAutoFlow: 'column',
          // equal halves, whatever is in them: the End card's padding must not widen one
          gridAutoColumns: 'minmax(0, 1fr)',
          // the Page's height, not the image's: an auto row takes its intrinsic height, a fraction of a px more (#187)
          gridTemplateRows: '100%',
        }}
      >
        {spread &&
          (left === null ? (
            <div style={fullSize} />
          ) : seeThrough ? (
            <SeeThrough white={backWhite} shade={backShade}>
              {(filter) => page(left, { scale: '-1 1', filter })}
            </SeeThrough>
          ) : (
            page(left)
          ))}
        {right === 0 ? (
          // the Cover is the front Board, the object the Shelf shows, with hard-cover corners and its spine edge
          <span
            className="face-cover"
            style={{
              position: 'absolute',
              left: from - x,
              top: -board,
              width: coverW,
              height: outline.height,
              overflow: 'hidden',
              borderRadius: `${atSpine}px ${outside}px ${outside}px ${atSpine}px`,
            }}
          >
            <img
              src={url(pages[0]!, pageLong)}
              alt=""
              style={{
                ...imageStyle,
                objectFit: 'cover',
                ...(blurs?.[0] && { backgroundImage: `url(${blurs[0]})` }),
              }}
            />
            <span
              style={{
                position: 'absolute',
                inset: '0 auto 0 0',
                width: COVER_SPINE,
                background: SPINE_EDGE,
                pointerEvents: 'none',
              }}
            />
          </span>
        ) : (
          page(right)
        )}
      </div>
    </div>
  );
}
