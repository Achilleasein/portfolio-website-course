import { usePageTitle } from 'usePageTitle';
import React, { useState } from 'react';

// Import custom components
import TypingHeader from 'components/TypingHeader';
import { useRecaptcha } from '../../recaptcha';
import CaptchaUnavailable from 'components/CaptchaUnavailable';

const AboutMe: React.FC = () => {
  const { containerRef, getToken, reset, status: captchaStatus } = useRecaptcha();
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  // The captcha is verified server-side by the downloadCv Cloud Function
  // (functions/src/index.ts); the PDF itself has no public URL.
  const handleDownloadClick = async () => {
    const token = getToken();
    if (!token) {
      setError('Please tick the "I\'m not a robot" box first.');
      return;
    }

    setError('');
    setDownloading(true);
    try {
      const res = await fetch('/api/cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Your_Name_CV.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CV download failed:', err);
      setError('The CV could not be downloaded. Please tick the box again and retry.');
    } finally {
      // reCAPTCHA tokens are single-use, so always reset the widget.
      reset();
      setDownloading(false);
    }
  };

  usePageTitle('My CV');

  return (
    <>
      <TypingHeader text="My CV" />
      <div className="page-main">
        <section id="about" className="card">
          <p>Placeholder: a short bio in your own words.</p>
          <p>Tick the box below to download the CV.</p>
          <div className="cv-download">
            <div className={`recaptcha-container${captchaStatus === 'failed' ? '' : ' is-reserved'}`} ref={containerRef}></div>
            {captchaStatus === 'failed' && (
              <CaptchaUnavailable alternative="Email me with the link on the Contact page and I'll send you the CV." />
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button id="download-cv-button" className="primary-button" onClick={handleDownloadClick}
              disabled={downloading || captchaStatus === 'failed'}>
              {downloading ? 'Downloading…' : 'Download CV'}
            </button>
          </div>
        </section>
      </div>
    </>
  );
};

export default AboutMe;
