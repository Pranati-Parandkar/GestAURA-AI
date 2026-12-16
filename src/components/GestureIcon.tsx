import { motion } from 'motion/react';
import {
  Hand,
  MousePointer2,
  HandGrab,
  HandFist,
  ThumbsUp,
  ThumbsDown,
  Layers,
} from 'lucide-react';
import type { GestureId } from '../types/gesture';

export function BrandMark({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      whileHover={{ rotate: [-4, 8, -4, 0] }}
      transition={{ duration: 0.45 }}
    >
      {/* Vibrant Magenta Sticker Backing */}
      <rect
        x="3"
        y="3"
        width="38"
        height="38"
        rx="12"
        fill="#CE267D"
        stroke="#1E1726"
        strokeWidth="2.6"
      />
      {/* Cute Sunny-Gold Cartoon Hand Buddy */}
      <path
        d="M22 10.5V21M17 13V21.5M27 12.5V21.5M31.5 16.5V23.8C31.5 28.8 27.6 32.5 22.4 32.5C17.4 32.5 14 29.4 13 24.8L11.4 19.2C11 17.8 12.8 16.8 14 17.8L17 20.5"
        fill="#F0C419"
        stroke="#1E1726"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Smiling Cartoon Eyes & Rosy Cheeks on Palm */}
      <circle cx="19.5" cy="24.5" r="1.25" fill="#1E1726" />
      <circle cx="25" cy="24.5" r="1.25" fill="#1E1726" />
      <path
        d="M20.2 27.4C21.2 28.5 23.2 28.5 24.2 27.4"
        stroke="#1E1726"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="17.5" cy="26.3" r="1.4" fill="#D45242" />
      <circle cx="27" cy="26.3" r="1.4" fill="#D45242" />
      {/* Lime Doodle Sparkle */}
      <path
        d="M34.5 7.5L35.4 9.6L37.5 10.5L35.4 11.4L34.5 13.5L33.6 11.4L31.5 10.5L33.6 9.6L34.5 7.5Z"
        fill="#D5E03B"
        stroke="#1E1726"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </motion.svg>
  );
}

export function DoodleSquiggle({
  className = 'w-20 h-2.5 text-[#D5E03B]',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 96 10"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M2 5.5C9 1.5 16 8.5 24 5C32 1.5 39 8.5 47 5C55 1.5 62 8.5 70 5C78 1.5 85 8.5 94 4.5"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GestureGlyph({
  gesture,
  className = 'w-5 h-5',
}: {
  gesture: GestureId;
  className?: string;
}) {
  switch (gesture) {
    case 'index_point':
      return <MousePointer2 className={className} strokeWidth={2.5} />;
    case 'pinch':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="2.7" fill="#D5E03B" />
          <path d="M5 7l4.5 3.5" />
          <path d="M19 17l-4.5-3.5" />
          <path d="M16.5 6.5l-2.5 3.2" />
        </svg>
      );
    case 'closed_fist':
      return <HandFist className={className} strokeWidth={2.5} />;
    case 'open_palm':
      return <Hand className={className} strokeWidth={2.5} />;
    case 'peace_sign':
      return <Layers className={className} strokeWidth={2.5} />;
    case 'thumbs_up':
      return <ThumbsUp className={className} strokeWidth={2.5} />;
    case 'thumbs_down':
      return <ThumbsDown className={className} strokeWidth={2.5} />;
    case 'three_fingers':
      return <HandGrab className={className} strokeWidth={2.5} />;
    case 'none':
    default:
      return <Hand className={className} strokeWidth={2.5} />;
  }
}
