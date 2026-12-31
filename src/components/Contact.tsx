import React, { useState } from 'react';

// Import custom components
import TypingHeader from 'components/TypingHeader';

// Import styles
import { FaEnvelope, FaPhone } from 'react-icons/fa';
import 'styles/landing_page.css';

/*
 * Anti-scraping for contact details.
 *
 * Values are stored reversed and base64-encoded, so the plain email/phone never
 * appear in the source, the JS bundle or the rendered HTML:
 * - The visible text is the *reversed* string in the DOM, flipped back for
 *   display with CSS (bidi-override), so it looks normal to visitors but
 *   scrapers reading the page get "moc.elpmaxe@...".
 * - The real mailto:/tel: href is only set when a visitor hovers, focuses,
 *   touches or clicks the link.
 * - Copying the text puts the correct (non-reversed) value on the clipboard.
 *
 * To change a value, encode it with:
 *   python3 -c "import base64,sys; print(base64.b64encode(sys.argv[1][::-1].encode()).decode())" "<value>"
 */
const ENCODED_EMAIL = 'bW9jLmVscG1heGVAdW95';
const ENCODED_PHONE = 'MDAwMDAwMDAwMDEr';

const reversed = (encoded: string): string => atob(encoded);
const decode = (encoded: string): string => reversed(encoded).split('').reverse().join('');

interface ProtectedLinkProps {
    encoded: string;
    scheme: 'mailto:' | 'tel:';
    label: string;
    icon: React.ReactNode;
}

const ProtectedLink: React.FC<ProtectedLinkProps> = ({ encoded, scheme, label, icon }) => {
    const [href, setHref] = useState<string | undefined>(undefined);
    const arm = () => setHref((current) => current ?? scheme + decode(encoded));

    const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
        if (!href) {
            // Clicked before hover/focus (e.g. keyboard shortcut): open it directly.
            e.preventDefault();
            window.location.href = scheme + decode(encoded);
        }
    };

    const handleCopy = (e: React.ClipboardEvent<HTMLSpanElement>) => {
        e.preventDefault();
        e.clipboardData.setData('text/plain', decode(encoded));
    };

    return (
        <a
            className="contact-link"
            href={href ?? '#contact'}
            onMouseEnter={arm}
            onFocus={arm}
            onTouchStart={arm}
            onClick={handleClick}
        >
            {icon}{' '}
            {/* The name for screen readers. Not an aria-label: that hides the
                visible text from checks that compare the two. */}
            <span className="visually-hidden">{label}</span>
            <span
                aria-hidden="true"
                onCopy={handleCopy}
                // inline-block isolates each value so the browser doesn't reorder them as one run.
                style={{ direction: 'rtl', unicodeBidi: 'bidi-override', display: 'inline-block' }}
            >
                {reversed(encoded)}
            </span>
        </a>
    );
};

/** The email and phone links on their own (the contact page puts them under the form). */
export const ContactLinks: React.FC = () => (
    <section id="contact">
        <ProtectedLink encoded={ENCODED_EMAIL} scheme="mailto:" label="Send me an email" icon={<FaEnvelope aria-hidden="true" />} />
        <span> | </span>
        <ProtectedLink encoded={ENCODED_PHONE} scheme="tel:" label="Call me" icon={<FaPhone aria-hidden="true" />} />
    </section>
);

const ContactSection: React.FC = () => {
    return (
        <>
        <TypingHeader text="Contact" as="h2" />
        <ContactLinks />
        </>
    );
};

export default ContactSection;
