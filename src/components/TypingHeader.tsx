import React, { useState, useEffect, useCallback, useRef } from 'react';

import "styles/elements/typingheader.css"; // Ensure the correct path for your styles

interface TypingHeaderProps {
  text: string;
  typingSpeed?: number;
  delayBeforeStart?: number;
  className?: string;
  onComplete?: () => void;
  /** The heading's level: a page has one h1, so sections use h2. */
  as?: 'h1' | 'h2';
}

/**
 * A React component that creates a typing effect for text with a blinking cursor.
 */
const TypingHeader: React.FC<TypingHeaderProps> = ({
  text,
  typingSpeed = 50,
  delayBeforeStart = 0,
  className = '',
  onComplete,
  as: Heading = 'h1',
}) => {
  // Reduced motion: show the whole title straight away, without typing it.
  const [reducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [displayedText, setDisplayedText] = useState(reducedMotion ? text : '');
  const [currentIndex, setCurrentIndex] = useState(reducedMotion ? text.length : 0);
  const [startTyping, setStartTyping] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const elementRef = useRef<HTMLSpanElement>(null);

  // Function to handle the typing effect
  const handleTyping = useCallback(() => {
    if (currentIndex < text.length) {
      setDisplayedText((prev) => prev + text.charAt(currentIndex));
      setCurrentIndex((prev) => prev + 1);
    } else if (!isComplete) {
      setIsComplete(true);
      if (onComplete) {
        onComplete();
      }
    }
  }, [currentIndex, text, onComplete, isComplete]);

  // Delay before starting the typing effect
  useEffect(() => {
    const timer = setTimeout(() => {
      setStartTyping(true);
    }, delayBeforeStart);

    return () => clearTimeout(timer);
  }, [delayBeforeStart]);

  // Start typing effect
  useEffect(() => {
    if (!startTyping) return;

    const typingInterval = setInterval(() => {
      handleTyping();
    }, typingSpeed);

    if (currentIndex >= text.length) {
      clearInterval(typingInterval);
    }

    return () => clearInterval(typingInterval);
  }, [startTyping, handleTyping, currentIndex, text.length, typingSpeed]);

  // Apply blinking cursor effect when typing is complete
  useEffect(() => {
    if (isComplete && elementRef.current) {
      elementRef.current.style.animation = 'blink 1s step-end infinite';
      elementRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    }
  }, [isComplete]);

  // Combine the default 'terminal-header' class with any additional classes
  const combinedClassName = `terminal-header ${className}`.trim();

  // A real heading for screen readers/SEO, named with the full title so the
  // typing animation isn't announced letter by letter.
  return (
    <Heading className="typing-heading" aria-label={text}>
      <span
        ref={elementRef}
        className={combinedClassName}
        aria-hidden="true"
      >
        {displayedText}
        <span className="cursor" />
      </span>
    </Heading>
  );
};

/**
 * Custom hook that returns a function to create typing effects
 */
export const useTypingHeader = () => {
  const createTypingHeader = (text: string, options: Omit<TypingHeaderProps, 'text'> = {}) => {
    return <TypingHeader text={text} {...options} />;
  };

  return { createTypingHeader };
};

export default TypingHeader;
