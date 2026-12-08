import React, { useState } from 'react';
import { resolveAssetUrl } from '../utils/url';

export default function LogoAvatar({ logo, name, color = '#C6A76A', size = 44, radius = 12 }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = resolveAssetUrl(logo);

  const initials = String(name || 'TT')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={`${name || 'Business'} logo`}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          objectFit: 'cover',
          background: '#101114',
          border: '1px solid rgba(198, 167, 106, 0.28)',
          flexShrink: 0,
          display: 'block',
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: 'linear-gradient(145deg, #222328, #101114)',
        color: '#E2CD9F',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'Playfair Display', Georgia, serif",
        fontWeight: 700,
        fontSize: Math.max(13, Math.round(size * 0.34)),
        letterSpacing: '0.04em',
        flexShrink: 0,
        border: `1px solid ${color || 'rgba(198, 167, 106, 0.4)'}`,
      }}
    >
      {initials || 'TT'}
    </div>
  );
}
