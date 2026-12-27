import React from 'react';
import TypingHeader from 'components/TypingHeader';
import { ContactLinks } from 'components/Contact';
import ContactForm from 'components/ContactForm';
import 'styles/landing_page.css';
import { usePageTitle } from 'usePageTitle';

// /contact: the contact form, with the email and phone links underneath. The
// landing page shows only the links, so it doesn't load the captcha script.
const ContactPage: React.FC = () => {
  usePageTitle('Contact');
  return (
  <>
    <TypingHeader text="Contact" />
    <div className="page-main">
      <ContactForm />
      <div className="contact-links-below">
        <ContactLinks />
      </div>
    </div>
  </>
  );
};

export default ContactPage;
