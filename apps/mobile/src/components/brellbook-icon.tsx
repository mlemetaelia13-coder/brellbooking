import { useId } from "react";
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from "react-native-svg";

export function BrellBookIcon({ size = 40 }: { size?: number }) {
  const gradientId = `bbGrad${useId().replace(/:/g, "")}`;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      fill="none"
      accessible={false}
    >
      <Defs>
        <LinearGradient
          id={gradientId}
          x1="120"
          y1="920"
          x2="904"
          y2="104"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0%" stopColor="#064E4B" />
          <Stop offset="52%" stopColor="#0D9488" />
          <Stop offset="100%" stopColor="#2DD4BF" />
        </LinearGradient>
      </Defs>

      <Rect width="1024" height="1024" rx="228" fill={`url(#${gradientId})`} />

      <Path
        d="M312 436V312C312 267.817 347.817 232 392 232H556C655.411 232 736 312.589 736 412C736 462.662 715.075 508.436 681.414 541.157C719.242 574.982 744 624.186 744 679C744 781.173 661.173 864 559 864H392C347.817 864 312 828.183 312 784V524"
        stroke="#FFFFFF"
        strokeWidth={68}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M432 628L512 708L668 548"
        stroke="#FFFFFF"
        strokeWidth={68}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M312 456C348 394 408 364 472 364C536 364 596 394 632 456C600 436 566 436 536 456C504 434 440 434 408 456C378 436 344 436 312 456Z"
        fill="#FFFFFF"
      />
      <Path
        d="M472 332V368"
        stroke="#FFFFFF"
        strokeWidth={24}
        strokeLinecap="round"
      />
    </Svg>
  );
}
