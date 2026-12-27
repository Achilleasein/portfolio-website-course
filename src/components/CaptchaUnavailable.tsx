import React from 'react';

const LINKEDIN = 'https://www.linkedin.com/in/your-profile/';

// Shown in place of the captcha when it can't load (useRecaptcha status
// 'failed'): usually a company network or content filter blocking Google.
const CaptchaUnavailable: React.FC<{ alternative: React.ReactNode }> = ({ alternative }) => (
  <div className="form-error captcha-unavailable" role="alert">
    <p>
      The captcha couldn't load. Some company networks and content blockers block Google's reCAPTCHA, which this
      page needs to stop spam bots.
    </p>
    <p>
      {alternative} You can also{' '}
      <a href={LINKEDIN} className="a-inline-href" target="_blank" rel="noopener noreferrer">
        message me on LinkedIn<span className="visually-hidden"> (opens in a new tab)</span>
      </a>
      , or try again from another network.
    </p>
  </div>
);

export default CaptchaUnavailable;
