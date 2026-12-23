import type { CollabPeerUser } from '@/lib/collabMeta';
import React from 'react';

export interface PeerCursorsProps {
  collabPeers: CollabPeerUser[] | undefined;
}

/** Live Multiplayer Peer Cursors */
export function PeerCursors({
  collabPeers,
}: PeerCursorsProps) {
  return (
    <>
      {collabPeers?.map((peer) => {
        if (
          !peer.pointer ||
          typeof peer.pointer.x !== 'number' ||
          typeof peer.pointer.y !== 'number' ||
          isNaN(peer.pointer.x) ||
          isNaN(peer.pointer.y)
        ) {
          return null;
        }
        return (
          <div
            key={`${peer.name}-${peer.clientID ?? peer.color}`}
            className="absolute top-0 left-0 pointer-events-none z-30 select-none will-change-transform [transform:translate3d(var(--pointer-x),var(--pointer-y),0)] transition-opacity duration-150 ease-out"
            style={
              {
                '--pointer-x': `${peer.pointer.x}px`,
                '--pointer-y': `${peer.pointer.y}px`,
                '--peer-color': peer.color,
              } as React.CSSProperties
            }
          >
            {/* Figma-style SVG Arrow Pointer */}
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              className="drop-shadow-md"
            >
              <path
                d="M3 3L10.5 21L14 13.5L21.5 10L3 3Z"
                fill="var(--peer-color)"
                stroke="#ffffff"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
            </svg>

            {/* Peer Name Tag Badge with Avatar Color - positioned snugly at arrow notch */}
            <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-white shadow-md shadow-black/25 whitespace-nowrap tracking-tight bg-[var(--peer-color)]">
              <span>{peer.name}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}
