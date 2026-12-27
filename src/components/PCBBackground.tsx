//components/PCBBackground.tsx
import React, { useState, useEffect, useRef, forwardRef } from "react";

// Dynamically import all SVGs
const leftImages = import.meta.glob<{ default: string }>("/src/assets/pcb_background_images/left_side/*.svg", { eager: true });
const rightImages = import.meta.glob<{ default: string }>("/src/assets/pcb_background_images/right_side/*.svg", { eager: true });

const getRandomImage = (images: Record<string, { default: string }>) => {
    const paths = Object.values(images).map((img) => img.default);
    return paths.length > 0 ? paths[Math.floor(Math.random() * paths.length)] : "";
};

interface PCBContainerProps {
    opacity: number;
}

const PCBContainer = forwardRef<HTMLDivElement, PCBContainerProps>(({ opacity }, ref) => {
    const [leftSvg, setLeftSvg] = useState<string | null>(null);
    const [rightSvg, setRightSvg] = useState<string | null>(null);

    useEffect(() => {
        const selectedLeftSvg = getRandomImage(leftImages);
        const selectedRightSvg = getRandomImage(rightImages);

        setLeftSvg(selectedLeftSvg);
        setRightSvg(selectedRightSvg);

    }, []);

    return (
        <div style={{ opacity: opacity }} ref={ref} aria-hidden="true">
            {leftSvg && (
                <img src={leftSvg} alt="" className="pcb-image left-pcb" />
            )}
            {rightSvg && (
                <img src={rightSvg} alt="" className="pcb-image right-pcb" />
            )}
        </div>
    );
});

PCBContainer.displayName = 'PCBContainer'; // Helps with debugging
export default PCBContainer;