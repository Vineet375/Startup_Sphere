import React from "react";

// A layered valley built in the browser, so the artwork stays crisp at any zoom.
export default function Landscape() {
  const grove = (x, y, n, h, seed) =>
    Array.from({ length: n }, (_, i) => {
      const size = h * (0.42 + 0.58 * Math.abs(Math.sin(i * 21.13 + seed)));
      return (
        <use
          key={i}
          href="#pine"
          transform={
            "translate(" +
            (x + i * h * 0.21) +
            " " +
            (y + Math.sin(i * 0.34) * 14 - i * seed) +
            ") scale(" +
            size / 100 +
            ")"
          }
        />
      );
    });
  return (
    <svg
      className="valley"
      viewBox="0 0 900 640"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="haze" x2="0" y2="1">
          <stop stopColor="#a5decd" />
          <stop offset=".62" stopColor="#f8efbf" />
          <stop offset="1" stopColor="#f7cf95" />
        </linearGradient>
        <linearGradient id="sunset" x2="0" y2="1">
          <stop stopColor="#ff875d" />
          <stop offset="1" stopColor="#ffcc76" />
        </linearGradient>
        <linearGradient id="river" x2=".14" y2="1">
          <stop stopColor="#ffeda8" />
          <stop offset="1" stopColor="#79dbbb" />
        </linearGradient>
        <linearGradient id="mist">
          <stop stopColor="#e1f5e9" />
          <stop offset=".45" stopColor="#e1f5e9" stopOpacity=".32" />
          <stop offset=".86" stopColor="#e1f5e9" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="paper">
          <stop stopColor="#fcfff2" />
          <stop offset="1" stopColor="#d3ff7c" />
        </linearGradient>
        <pattern
          id="ripple"
          width="96"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M3 8h28m20 8h36"
            stroke="#fdfad7"
            opacity=".6"
            strokeWidth="1.7"
          />
        </pattern>
        <path
          id="pine"
          d="M0-100L-11-67-6-69-17-44-10-46-23-19-15-22-29 1H29L16-22 23-19 11-46 17-44 6-69 11-67Z"
        />
        <path
          id="water"
          d="M554 387C708 406 337 419 537 443S668 489 499 510 324 581 786 642H90Q127 537 429 489T440 449C280 414 684 393 524 387Z"
        />
      </defs>
      <path fill="url(#haze)" d="M0 0h900v640H0z" />
      <circle cx="634" cy="273" r="166" fill="url(#sunset)" />
      <g fill="none" stroke="#fffce1" opacity=".46" strokeWidth="1.2">
        {[184, 216, 270].map((r) => (
          <circle key={r} cx="634" cy="273" r={r} />
        ))}
      </g>
      <g fill="#fffbe4" opacity=".86">
        <path d="M82 141H377Q345 128 308 132C298 116 275 111 254 119C226 76 174 92 164 121Q119 115 82 141Z" />
        <path d="M665 217H940V132Q902 128 887 161Q821 151 800 194Q787 188 763 202Q703 200 665 217Z" />
        <path d="M240 263H553Q522 252 454 251Q405 207 354 240Q312 228 290 254Z" />
      </g>
      <path
        fill="#a6cfac"
        d="M0 290L134 222 242 300 325 268 414 338 488 306 551 343 606 315 679 340 755 293 900 330V640H0Z"
      />
      <path
        fill="#80b899"
        d="M0 368L175 286 282 341 315 329 445 380 580 366 651 330 685 339 843 242 900 264V640H0Z"
      />
      <path
        fill="#459485"
        d="M900 240L787 319 756 311 687 364 550 391 419 348 368 362 198 308 0 376V640H900Z"
      />
      <path fill="#338779" d="M0 364L317 364Q496 420 900 362V640H0Z" />
      <use href="#water" fill="url(#river)" />
      <use href="#water" fill="url(#ripple)" />
      <path
        fill="#227769"
        d="M900 303C810 323 782 402 583 433Q726 453 649 502L900 509Z"
      />
      <g fill="#227769">{grove(740, 400, 24, 47, 3.5)}</g>
      <path
        fill="#135951"
        d="M900 389C792 431 762 487 514 529C602 559 611 608 786 640H900Z"
      />
      <g fill="#135951">{grove(650, 507, 24, 64, 5)}</g>
      <path fill="#1f7768" d="M0 314Q218 362 382 432L265 514 0 565Z" />
      <g fill="#1f7768">{grove(153, 372, 24, 42, -2.9)}</g>
      <path fill="#09453e" d="M0 421Q292 449 425 660H0Z" />
      <path fill="#0a3a36" d="M900 450Q799 526 493 628L460 640H900Z" />
      <g fill="#0a3a36">
        {grove(599, 597, 22, 92, 4)}
        {grove(800, 545, 6, 180, 10)}
      </g>
      <g fill="#072e2b">
        {grove(740, 642, 9, 157, 3)}
        {grove(245, 595, 9, 76, -4)}
      </g>
      <path fill="url(#mist)" d="M0 0h900v640H0z" />
      <g stroke="#184e42" fill="none" strokeWidth="2.8" strokeLinecap="round">
        <path d="M295 183q12-3 18 6 3-11 15-13m-63 33q8-3 14 4 5-9 12-8m475-118q11-2 17 7 6-12 17-11m-14 35q9-2 13 5 6-8 13-7" />
        <path
          className="flightTrail"
          d="M-3 534C120 540 166 339 289 348C367 354 362 434 307 412C242 386 371 271 482 235"
          strokeDasharray="7 10"
        />
      </g>
      <g className="glider">
        <path
          fill="#123c36"
          d="M386 185L726 62 588 273 510 228 454 269 458 210Z"
        />
        <path fill="url(#paper)" d="M386 185L726 62 458 210Z" />
        <path fill="#70b443" d="M458 210L726 62 485 213 454 269Z" />
        <path fill="url(#paper)" d="M485 213L726 62 588 273Z" />
        <path fill="#b7e65a" d="M485 213L588 273 510 227 454 269Z" />
      </g>
    </svg>
  );
}
