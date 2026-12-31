import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  Copy,
  ExternalLink,
  AlertCircle,
  Check,
  PauseCircle,
  MessageSquare,
  HelpCircle,
  Image,
} from 'lucide-react';
import LogoAvatar from '../../components/LogoAvatar';
import { useToast } from '../../components/ToastContext';
import { publicService } from '../../services/publicService';
import { REVIEW_LANGUAGES, LANGUAGE_LABELS } from '../../services/businessService';
import { getApiErrorMessage } from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';
import { isSafeHttpUrl } from '../../utils/url';
import { getOrCreateSessionId } from '../../utils/formatters';

const SENTIMENTS = ['Positive', 'Neutral', 'Constructive Feedback'];
const LENGTHS = [
  { value: 'short', label: 'Short Review' },
  { value: 'medium', label: 'Medium Review' },
  { value: 'detailed', label: 'Detailed Review' },
  { value: 'all', label: 'All Lengths' },
];

// ---- Saved progress (survives page refresh) ----
const STORAGE_PREFIX = 'tt_review_state_v1:';
const STATE_TTL_MS = 24 * 60 * 60 * 1000; // saved progress is kept for 24 hours

// (No module-level hooks — all theme state lives inside ReviewPage below.)

function loadSavedState(slug) {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + slug);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    if (!data.savedAt || Date.now() - data.savedAt > STATE_TTL_MS) {
      window.localStorage.removeItem(STORAGE_PREFIX + slug);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function writeSavedState(slug, data) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + slug, JSON.stringify(data));
  } catch {
    // storage full or blocked (private mode) - page still works, just without saving
  }
}

// Style for a length button that has already been used (greyed out)
const USED_BTN_STYLE = {
  background: '#e7e5e0',
  color: '#9a968c',
  borderColor: '#d6d3cc',
  boxShadow: 'none',
  cursor: 'not-allowed',
  opacity: 0.8,
};

function WhatsAppBrandIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.31 20.62C8.76 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2Z"
        fill="#25D366"
      />
      <path
        d="M17.46 14.79C17.17 14.64 15.72 13.93 15.45 13.83C15.18 13.73 14.99 13.69 14.79 13.98C14.59 14.27 14.03 14.94 13.85 15.14C13.68 15.33 13.5 15.36 13.21 15.21C12.91 15.06 11.96 14.75 10.83 13.74C9.95 12.96 9.36 11.99 9.19 11.7C9.02 11.4 9.17 11.24 9.32 11.1C9.45 10.97 9.61 10.76 9.76 10.59C9.91 10.42 9.96 10.3 10.06 10.1C10.16 9.9 10.11 9.73 10.03 9.58C9.96 9.43 9.37 7.98 9.12 7.39C8.88 6.81 8.64 6.89 8.46 6.88C8.29 6.87 8.09 6.87 7.89 6.87C7.69 6.87 7.37 6.95 7.1 7.24C6.83 7.53 6.07 8.25 6.07 9.7C6.07 11.15 7.13 12.55 7.27 12.75C7.42 12.94 9.36 15.93 12.33 17.21C13.03 17.52 13.58 17.7 14.01 17.84C14.72 18.06 15.36 18.03 15.87 17.95C16.44 17.86 17.61 17.24 17.86 16.55C18.1 15.86 18.1 15.27 18.03 15.15C17.95 15.03 17.76 14.94 17.46 14.79Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function InstagramBrandIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ig-vip-grad" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F58529" />
          <stop offset="35%" stopColor="#DD2A7B" />
          <stop offset="70%" stopColor="#8134AF" />
          <stop offset="100%" stopColor="#515BD4" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-vip-grad)" />
      <circle cx="12" cy="12" r="4.2" stroke="#FFFFFF" strokeWidth="1.9" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="#FFFFFF" />
    </svg>
  );
}

export default function ReviewPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [pageState, setPageState] = useState('loading'); // loading | active | inactive | not_found | error
  const [business, setBusiness] = useState(null);

  const [experienceInput, setExperienceInput] = useState('');
  const [additionalFeedback, setAdditionalFeedback] = useState('');
  const [sentiment, setSentiment] = useState('Auto');
  const [length, setLength] = useState('medium');
  const [language, setLanguage] = useState('English');

  const [generatedReview, setGeneratedReview] = useState('');
  const [drafts, setDrafts] = useState([]); // array of {style, text}
  const [activeDraftIndex, setActiveDraftIndex] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState('');
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [needsMoreDetails, setNeedsMoreDetails] = useState(false);
  const [writingStyle, setWritingStyle] = useState('');

  // Lengths (short / medium / detailed) already generated once. Each can be used only one time.
  const [usedLengths, setUsedLengths] = useState([]);
  // Length currently being generated (not saved until it succeeds)
  const [pendingLength, setPendingLength] = useState(null);
  // Slug whose saved progress has been restored (saving starts only after this)
  const [hydratedSlug, setHydratedSlug] = useState(null);

  // Theme from backend
  const [siteTheme, setSiteTheme] = useState({
    primaryColor: '#C6A76A',
    secondaryColor: '#E2CD9F',
    siteImage: '',
    siteImageEnabled: true,
  });
  const [themeLoaded, setThemeLoaded] = useState(false);

  const trackedVisitRef = useRef('');
  // Synchronous guard so rapid / angry multi-clicks can never fire two requests
  const generatingRef = useRef(false);
  // Time the saved progress was first created (so the 24h window does not keep extending)
  const savedAtRef = useRef(Date.now());

  // Load theme colors from backend
  useEffect(() => {
    let mounted = true;
    publicService
      .getSettings()
      .then((res) => {
        if (!mounted) return;
        if (res?.settings) {
          const s = res.settings;
          const theme = {
            primaryColor: s.primaryColor || '#C6A76A',
            secondaryColor: s.secondaryColor || '#E2CD9F',
            siteImage: s.siteImage || '',
            siteImageEnabled: s.siteImageEnabled !== false,
          };
          setSiteTheme(theme);
          // Apply to CSS variables for immediate use
          document.documentElement.style.setProperty('--gold', theme.primaryColor);
          document.documentElement.style.setProperty('--border-gold', hexToRgba(theme.primaryColor, 0.35));
          document.documentElement.style.setProperty('--gold-soft', theme.secondaryColor);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setThemeLoaded(true);
      });
    return () => { mounted = false; };
  }, []);

  // Helper: convert hex to rgba
  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setPageState('loading');
    setBusiness(null);
    setAiError('');

    // Restore saved progress for this business (if any)
    const saved = loadSavedState(slug);
    savedAtRef.current = saved?.savedAt || Date.now();

    const savedUsed = Array.isArray(saved?.usedLengths)
      ? saved.usedLengths.filter((v) => LENGTHS.some((l) => l.value === v))
      : [];
    const savedLength = LENGTHS.some((l) => l.value === saved?.length) ? saved.length : 'medium';
    const firstFree = LENGTHS.find((l) => !savedUsed.includes(l.value));

    setUsedLengths(savedUsed);
    setPendingLength(null);
    setGeneratedReview(typeof saved?.generatedReview === 'string' ? saved.generatedReview : '');
    setExperienceInput(typeof saved?.experienceInput === 'string' ? saved.experienceInput : '');
    setAdditionalFeedback(
      typeof saved?.additionalFeedback === 'string' ? saved.additionalFeedback : ''
    );
    setSentiment(SENTIMENTS.includes(saved?.sentiment) ? saved.sentiment : 'Auto');
    setLength(
      savedUsed.includes(savedLength) && firstFree ? firstFree.value : savedLength
    );
    setHydratedSlug(slug);

    publicService
      .getBusinessBySlug(slug)
      .then((res) => {
        if (!mounted) return;
        if (!res.isActive) {
          setBusiness(res.business);
          setPageState('inactive');
          return;
        }
        setBusiness(res.business);

        // Apply business-specific theme colors if available
        if (res.business.themeColor) {
          const primaryColor = res.business.themeColor;
          const borderColor = res.business.themeBorderColor || primaryColor;
          document.documentElement.style.setProperty('--gold', primaryColor);
          document.documentElement.style.setProperty(
            '--border-gold',
            borderColor.startsWith('#') && borderColor.length === 7
              ? hexToRgba(borderColor, 0.3)
              : borderColor
          );
        }

        const restoredLang = REVIEW_LANGUAGES.includes(saved?.language)
          ? saved.language
          : 'English'; // Always default to English for fresh visits
        setLanguage(restoredLang);
        setPageState('active');

        const source = searchParams.get('source');
        const visitKey = `${slug}:${source || 'direct'}`;
        if (trackedVisitRef.current !== visitKey) {
          trackedVisitRef.current = visitKey;
          const sessionId = getOrCreateSessionId();
          const eventType = source === 'qr' ? 'qr_visit' : 'page_visit';
          publicService
            .trackEvent(slug, {
              eventType,
              sessionId,
              metadata: { source: source || 'direct' },
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 404) {
          setPageState('not_found');
        } else {
          setPageState('error');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [slug, searchParams]);

  // Save progress so a page refresh does not erase anything
  useEffect(() => {
    if (hydratedSlug !== slug) return;
    writeSavedState(slug, {
      savedAt: savedAtRef.current,
      experienceInput,
      additionalFeedback,
      sentiment,
      length,
      language,
      generatedReview,
      // a length still being generated is not saved until it succeeds
      usedLengths: usedLengths.filter((v) => v !== pendingLength),
    });
  }, [
    hydratedSlug,
    slug,
    experienceInput,
    additionalFeedback,
    sentiment,
    length,
    language,
    generatedReview,
    usedLengths,
    pendingLength,
  ]);

  const requestReviewGeneration = async (overrideLength = length) => {
    // Block double-clicks while a request is running
    if (generatingRef.current) return;

    // Block a length that was already used once
    if (usedLengths.includes(overrideLength)) {
      toast.error('This review length was already used. Please choose another one.');
      return;
    }

    generatingRef.current = true;
    setGenerating(true);
    setPendingLength(overrideLength);
    setAiError('');
    setLength(overrideLength);
    // Lock this length immediately (greys the button right on click)
    setUsedLengths((prev) => (prev.includes(overrideLength) ? prev : [...prev, overrideLength]));

    try {
      const draftCount = overrideLength === 'all' ? 1 : 2; // when multi-draft, request 2 alternatives
      const res = await publicService.generateReview(slug, {
        experienceInput: experienceInput.trim(),
        additionalFeedback: additionalFeedback.trim(),
        sentiment,
        length: overrideLength,
        language,
        sessionId: getOrCreateSessionId(),
        variationSeed: Date.now().toString(36),
        draftCount,
      });

      // Handle multi-draft response (new format)
      if (res.drafts && res.drafts.length > 0) {
        setDrafts(res.drafts);
        setActiveDraftIndex(0);
        setGeneratedReview(res.drafts[0].text);
        setWritingStyle(res.writingStyle || '');
      } else {
        // Single draft or 'all' lengths
        setGeneratedReview(res.review || '');
        setDrafts([]);
      }
      setNeedsMoreDetails(res.needsMoreDetails || false);
      toast.success('Your review draft is ready!');

      // Move the dropdown to the next length that is still available
      const nextAvailable = LENGTHS.find(
        (l) => l.value !== overrideLength && !usedLengths.includes(l.value)
      );
      if (nextAvailable) setLength(nextAvailable.value);
    } catch (err) {
      // Request failed: give the length back so the user can retry
      setUsedLengths((prev) => prev.filter((v) => v !== overrideLength));
      const msg = getApiErrorMessage(
        err,
        'Unable to generate review right now. Please try again.'
      );
      setAiError(msg);
      toast.error(msg);
    } finally {
      generatingRef.current = false;
      setPendingLength(null);
      setGenerating(false);
    }
  };

  const handleCopyOnly = async () => {
    if (!generatedReview.trim()) {
      toast.error('Please generate or write your review first.');
      return;
    }
    try {
      await copyToClipboard(generatedReview.trim());
      setCopiedRecently(true);
      setTimeout(() => setCopiedRecently(false), 2200);
      toast.success('Your review has been copied successfully!');
      publicService
        .trackEvent(slug, {
          eventType: 'copy_click',
          sessionId: getOrCreateSessionId(),
        })
        .catch(() => {});
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCopyAndContinueToGoogle = async () => {
    const finalReview = generatedReview.trim();
    if (!finalReview) {
      toast.error('Please generate or enter your review before continuing.');
      return;
    }

    if (!isSafeHttpUrl(business?.googleReviewUrl)) {
      toast.error('Google Review link is not configured properly for this business.');
      return;
    }

    const sessionId = getOrCreateSessionId();

    try {
      await copyToClipboard(finalReview);
      toast.success('Your review has been copied successfully!');
      publicService.trackEvent(slug, { eventType: 'copy_click', sessionId }).catch(() => {});
    } catch (err) {
      toast.error(err.message || 'Could not auto-copy review. Please copy it manually.');
    }

    publicService
      .trackEvent(slug, { eventType: 'google_redirect_click', sessionId })
      .catch(() => {});

    window.open(business.googleReviewUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSocialClick = (platform, url) => {
    if (!isSafeHttpUrl(url)) return;
    publicService
      .trackEvent(slug, {
        eventType: platform === 'whatsapp' ? 'whatsapp_click' : 'instagram_click',
        sessionId: getOrCreateSessionId(),
      })
      .catch(() => {});
  };

  if (loading) {
    return (
      <div className="public-page">
        <div
          style={{
            margin: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <div className="spinner spinner-lg" />
          <p style={{ margin: 0, color: '#6b675e', fontSize: 13.5 }}>
            Preparing your experience...
          </p>
        </div>
      </div>
    );
  }

  if (pageState === 'not_found' || pageState === 'error') {
    return (
      <div className="public-page">
        <div className="public-container animate-enter">
          <div className="public-card" style={{ textAlign: 'center', padding: '38px 24px' }}>
            <AlertCircle size={38} color="#dc2626" style={{ margin: '0 auto' }} />
            <h1 style={{ margin: 0, fontSize: 22, color: '#101114' }}>
              {pageState === 'not_found' ? 'Business Page Not Found' : 'Unable to Load Page'}
            </h1>
            <p style={{ margin: 0, color: '#635f57', lineHeight: 1.6, fontSize: 14.5 }}>
              {pageState === 'not_found'
                ? 'The review link or QR code you scanned does not match an active business.'
                : 'Something went wrong while loading this review page. Please refresh and try again.'}
            </p>
          </div>
        </div>
        <footer className="public-footer">Powered by TT AI Review Generator</footer>
      </div>
    );
  }

  if (pageState === 'inactive') {
    return (
      <div className="public-page">
        <div className="public-container animate-enter">
          <div className="public-brand-header">
            <div className="public-logo-ring">
              <LogoAvatar
                logo={business?.logo}
                name={business?.businessName}
                color="#C6A76A"
                size={68}
                radius={17}
              />
            </div>
            <h1 className="public-business-name">{business?.businessName}</h1>
          </div>

          <div className="public-card" style={{ textAlign: 'center', padding: '36px 22px' }}>
            <PauseCircle size={36} color="#C6A76A" style={{ margin: '0 auto' }} />
            <h2 style={{ margin: 0, fontSize: 20, color: '#101114' }}>
              Review Page Currently Inactive
            </h2>
            <p style={{ margin: 0, color: '#635f57', fontSize: 14.5, lineHeight: 1.6 }}>
              This business&apos;s feedback page is temporarily unavailable. Please check back later
              or contact the business directly.
            </p>
          </div>
        </div>
        <footer className="public-footer">Powered by TT AI Review Generator</footer>
      </div>
    );
  }

  const showWhatsapp = Boolean(business?.whatsapp?.enabled && isSafeHttpUrl(business?.whatsapp?.url));
  const showInstagram = Boolean(
    business?.instagram?.enabled && isSafeHttpUrl(business?.instagram?.url)
  );

  const allLengthsUsed = LENGTHS.every((l) => usedLengths.includes(l.value));
  const selectedLengthUsed = usedLengths.includes(length);

  return (
    <div className="public-page">
      <div className="public-container animate-enter">
        {/* TOP: Business Logo, Business Name, Welcome Message */}
        <header className="public-brand-header">
          {/* Site Image (optional, from admin settings) */}
          {siteTheme.siteImage && siteTheme.siteImageEnabled && (
            <div
              style={{
                width: '100%',
                maxWidth: 520,
                marginBottom: 16,
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid rgba(198, 167, 106, 0.3)',
                background: '#fff',
              }}
            >
              <img
                src={siteTheme.siteImage}
                alt={`${business.businessName} banner`}
                style={{ width: '100%', height: 'auto', display: 'block', objectFit: 'cover' }}
              />
            </div>
          )}

          <div className="public-logo-ring" style={{ borderColor: siteTheme.primaryColor }}>
            <LogoAvatar
              logo={business.logo}
              name={business.businessName}
              color={business.themeColor || siteTheme.primaryColor}
              size={72}
              radius={18}
            />
          </div>
          <span className="public-category-pill" style={{ background: `rgba(${parseInt(siteTheme.primaryColor.slice(1,3),16)}, ${parseInt(siteTheme.primaryColor.slice(3,5),16)}, ${parseInt(siteTheme.primaryColor.slice(5,7),16)}, 0.15)`, borderColor: `rgba(${parseInt(siteTheme.primaryColor.slice(1,3),16)}, ${parseInt(siteTheme.primaryColor.slice(3,5),16)}, ${parseInt(siteTheme.primaryColor.slice(5,7),16)}, 0.38)`, color: siteTheme.primaryColor }}>
            {business.category}
          </span>
          <h1 className="public-business-name">{business.businessName}</h1>
          {business.welcomeMessage && <p className="public-welcome">{business.welcomeMessage}</p>}
        </header>

        {/* MIDDLE: AI Review Generator */}
        <main className="public-card" style={{ borderTopColor: siteTheme.primaryColor }}>
          <div>
            <h2 className="public-card-title">Your Experience Deserves to Be Heard.</h2>
            <p className="public-card-subtitle">
              Share your experience with a beautifully crafted review.
            </p>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="exp-input">
              How was your experience?
            </label>
            <textarea
              id="exp-input"
              className="form-textarea"
              style={{ minHeight: 84 }}
              placeholder={`Tell us about your visit to ${business.businessName}...`}
              value={experienceInput}
              onChange={(e) => setExperienceInput(e.target.value)}
            />
          </div>

          <div className="form-field">
            <span className="form-label">Experience Tone</span>
            <div className="pill-group">
              {SENTIMENTS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`pill-btn ${sentiment === item ? 'active' : ''}`}
                  onClick={() => {
    if (sentiment === item) {
      setSentiment('Auto');
    } else {
      setSentiment(item);
    }
  } }
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: 12,
            }}
          >
            <div className="form-field">
              <label className="form-label" htmlFor="lang-select">
                Review Language
              </label>
              <select
                id="lang-select"
                className="form-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {REVIEW_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang] || lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="len-select">
                Review Length
              </label>
              <select
                id="len-select"
                className="form-select"
                value={length}
                onChange={(e) => setLength(e.target.value)}
              >
                {LENGTHS.map((l) => (
                  <option key={l.value} value={l.value} disabled={usedLengths.includes(l.value)}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            className="btn-ai-generate"
            onClick={() => requestReviewGeneration(length)}
            disabled={generating || selectedLengthUsed}
            style={{
              ...(selectedLengthUsed && !generating
                ? { ...USED_BTN_STYLE, background: '#d9d7d1' }
                : {}),
              background: generating || selectedLengthUsed ? undefined : 'var(--obsidian)',
              borderColor: generating || selectedLengthUsed ? undefined : `rgba(${parseInt(siteTheme.primaryColor.slice(1,3),16)}, ${parseInt(siteTheme.primaryColor.slice(3,5),16)}, ${parseInt(siteTheme.primaryColor.slice(5,7),16)}, 0.58)`,
              color: generating || selectedLengthUsed ? undefined : 'var(--ivory)',
            }}
          >
            {generating ? (
              <>
                <span className="spinner" style={{ borderColor: 'rgba(16,17,20,0.22)', borderTopColor: '#101114' }} />
                <span>Crafting Your Review...</span>
              </>
            ) : (
              <>
                <Sparkles size={17} style={{ color: siteTheme.primaryColor }} />
                <span>
                  {allLengthsUsed
                    ? 'All review lengths used'
                    : selectedLengthUsed
                    ? 'Choose another length'
                    : 'Generate Review'}
                </span>
              </>
            )}
          </button>

          {aiError && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                fontSize: 13.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{aiError}</span>
              </div>
              <button
                type="button"
                className="public-btn-outline"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => requestReviewGeneration(length)}
                disabled={generating || selectedLengthUsed}
              >
                <RefreshCw size={14} />
                <span>Retry AI Generation</span>
              </button>
            </div>
          )}

          {needsMoreDetails && generatedReview === '' && (
            <div
              style={{
                padding: '16px 18px',
                borderRadius: 12,
                background: '#fffbf0',
                border: '1px solid #f5e6a0',
                color: '#8a7000',
                fontSize: 13.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <HelpCircle size={19} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong style={{ fontSize: 14.5 }}>Add a few more details for a better review</strong>
                  <p style={{ margin: '4px 0 0', lineHeight: 1.5 }}>
                    The AI can write a much more natural, specific review when you share what actually happened during your visit.
                    Even a sentence or two helps — what did you order, try, or experience?
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="public-btn-outline"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {}}
              >
                <MessageSquare size={14} />
                <span>I&apos;ll add more details</span>
              </button>
            </div>
          )}

          {generatedReview !== '' && (
            <div
              className="generated-box"
              style={{
                borderLeftColor: siteTheme.primaryColor,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: siteTheme.primaryColor,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {drafts.length > 0
                    ? `Draft ${activeDraftIndex + 1} of ${drafts.length} — ${drafts[activeDraftIndex]?.style || writingStyle}`
                    : 'Editable Review Draft'}
                </span>
                {drafts.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, color: '#6b675e' }}>Alternatives:</span>
                    {drafts.map((d, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setActiveDraftIndex(i);
                          setGeneratedReview(d.text);
                          setWritingStyle(d.style);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 16,
                          border: '1px solid',
                          background: i === activeDraftIndex ? siteTheme.primaryColor : 'transparent',
                          color: i === activeDraftIndex ? '#ffffff' : '#6b675e',
                          borderColor: i === activeDraftIndex ? siteTheme.primaryColor : '#dcd6ca',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        aria-pressed={i === activeDraftIndex}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                )}
                <span style={{ fontSize: 11.5, color: '#6b675e' }}>
                  Personalize before posting
                </span>
              </div>

              <textarea
                className="review-editor"
                value={generatedReview}
                onChange={(e) => setGeneratedReview(e.target.value)}
                aria-label="Generated review text"
              />

              <div className="review-tools">
                <button type="button" className="public-btn-outline" onClick={handleCopyOnly}>
                  {copiedRecently ? <Check size={13.5} color="#16a34a" /> : <Copy size={13.5} />}
                  <span>{copiedRecently ? 'Copied' : 'Copy Review'}</span>
                </button>
                {drafts.length > 1 && (
                  <button
                    type="button"
                    className="public-btn-outline"
                    onClick={() => requestReviewGeneration(length)}
                    disabled={generating}
                    style={{ background: 'transparent', borderColor: siteTheme.primaryColor, color: siteTheme.primaryColor }}
                  >
                    <RefreshCw size={13.5} />
                    <span>Regenerate Alternatives</span>
                  </button>
                )}
              </div>

              <div className="pill-group">
                {LENGTHS.map((l) => {
                  const used = usedLengths.includes(l.value);
                  return (
                    <button
                      key={l.value}
                      type="button"
                      className="pill-btn"
                      style={{
                        minHeight: 34,
                        fontSize: 12,
                        ...(used ? USED_BTN_STYLE : {}),
                      }}
                      onClick={() => requestReviewGeneration(l.value)}
                      disabled={generating || used}
                      aria-disabled={generating || used}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
              <p style={{ margin: 0, fontSize: 11.5, color: '#6b675e' }}>
                Each review length can be generated only once.
              </p>
            </div>
          )}

          {generatedReview.trim() !== '' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="cta-google-btn"
                onClick={handleCopyAndContinueToGoogle}
                style={{
                  background: `linear-gradient(180deg, #191a1f 0%, var(--obsidian) 100%)`,
                  borderColor: `rgba(${parseInt(siteTheme.primaryColor.slice(1,3),16)}, ${parseInt(siteTheme.primaryColor.slice(3,5),16)}, ${parseInt(siteTheme.primaryColor.slice(5,7),16)}, 0.65)`,
                  color: siteTheme.secondaryColor,
                }}
              >
                <Copy size={17} />
                <span>COPY &amp; CONTINUE TO GOOGLE REVIEW</span>
                <ExternalLink size={16} />
              </button>
              <p
                style={{
                  margin: 0,
                  textAlign: 'center',
                  fontSize: 12,
                  color: '#6b675e',
                }}
              >
                Copies your review so you can paste &amp; submit it directly on Google.
              </p>
            </div>
          )}
        </main>

        {/* BOTTOM: WhatsApp & Instagram Buttons */}
        {(showWhatsapp || showInstagram) && (
          <section className="social-row" aria-label="Connect with business">
            {showWhatsapp && (
              <a
                href={business.whatsapp.url}
                target="_blank"
                rel="noopener noreferrer"
                className="social-btn social-whatsapp"
                onClick={() => handleSocialClick('whatsapp', business.whatsapp.url)}
                style={{ borderColor: siteTheme.primaryColor }}
              >
                <WhatsAppBrandIcon />
                <span>WhatsApp</span>
              </a>
            )}
            {showInstagram && (
              <a
                href={business.instagram.url}
                target="_blank"
                rel="noopener noreferrer"
                className="social-btn social-instagram"
                onClick={() => handleSocialClick('instagram', business.instagram.url)}
                style={{ borderColor: siteTheme.secondaryColor }}
              >
                <InstagramBrandIcon />
                <span>Instagram</span>
              </a>
            )}
          </section>
        )}
      </div>

      {/* FOOTER */}
      <footer className="public-footer">Powered by TT AI Review Generator</footer>
    </div>
  );
}
