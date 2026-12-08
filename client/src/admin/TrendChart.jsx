import React from 'react';

export default function TrendChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <div
        style={{
          padding: '36px 16px',
          textAlign: 'center',
          border: '1px dashed var(--border-dark)',
          borderRadius: 12,
          color: 'var(--warm-grey)',
          fontSize: 13,
        }}
      >
        Activity trend chart will populate automatically as customer QR scans, AI review drafts,
        and Google redirects are recorded.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) =>
      Math.max(d.qrScans || 0, d.pageVisits || 0, d.reviewGenerations || 0, d.googleRedirects || 0)
    )
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          fontSize: 12,
          color: 'var(--warm-grey)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              background: '#C6A76A',
              display: 'inline-block',
            }}
          />
          QR Scans
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              background: '#E2CD9F',
              display: 'inline-block',
            }}
          />
          AI Generations
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              background: '#75726B',
              display: 'inline-block',
            }}
          />
          Google Redirects
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${data.length}, minmax(26px, 1fr))`,
          gap: 8,
          alignItems: 'end',
          height: 160,
          padding: '14px 10px 8px',
          background: 'var(--obsidian)',
          border: '1px solid var(--border-dark)',
          borderRadius: 12,
          overflowX: 'auto',
        }}
      >
        {data.map((item) => {
          const qrH = Math.round(((item.qrScans || 0) / maxVal) * 112);
          const aiH = Math.round(((item.reviewGenerations || 0) / maxVal) * 112);
          const ggH = Math.round(((item.googleRedirects || 0) / maxVal) * 112);
          const shortDate = item.date?.slice(5) || '';

          return (
            <div
              key={item.date}
              title={`${item.date}: ${item.qrScans} QR, ${item.reviewGenerations} AI, ${item.googleRedirects} Google`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                height: '100%',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 3,
                  height: 116,
                }}
              >
                <div
                  style={{
                    width: 6,
                    height: Math.max(3, qrH),
                    borderRadius: '3px 3px 0 0',
                    background: '#C6A76A',
                    transition: 'height 0.25s ease',
                  }}
                />
                <div
                  style={{
                    width: 6,
                    height: Math.max(3, aiH),
                    borderRadius: '3px 3px 0 0',
                    background: '#E2CD9F',
                    transition: 'height 0.25s ease',
                  }}
                />
                <div
                  style={{
                    width: 6,
                    height: Math.max(3, ggH),
                    borderRadius: '3px 3px 0 0',
                    background: '#75726B',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
              <span style={{ fontSize: 10, color: 'var(--muted-grey)', whiteSpace: 'nowrap' }}>
                {shortDate}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
