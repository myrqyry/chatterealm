import React, { useRef, useEffect, useMemo } from 'react';
import { gsap } from 'gsap';
import rough from 'roughjs';
import type { Options } from 'roughjs/bin/core';
import { inkSeed } from '../../services/cataclysmInk';

const EMPTY_SHAPE_PROPS: Partial<Options> = {};

interface RoughAnimatedShapeProps {
  width?: number;
  height?: number;
  animationType?: 'draw' | 'fade' | 'scale' | 'bounce';
  duration?: number;
  delay?: number;
  roughness?: number;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  fillStyle?: 'hachure' | 'solid' | 'zigzag' | 'cross-hatch' | 'dots' | 'dashed' | 'zigzag-line';
  shape?: 'rectangle' | 'circle' | 'ellipse' | 'line' | 'path';
  shapeProps?: Partial<Options>;
  seed?: number;
  className?: string;
}

export const RoughAnimatedShape: React.FC<RoughAnimatedShapeProps> = ({
  width = 200,
  height = 200,
  animationType = 'draw',
  duration = 2,
  delay = 0,
  roughness = 1,
  stroke = '#000',
  strokeWidth = 2,
  fill = 'transparent',
  fillStyle = 'hachure',
  shape = 'rectangle',
  shapeProps = EMPTY_SHAPE_PROPS,
  seed = 1,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pathRefs = useRef<Array<SVGPathElement | null>>([]);
  const generator = useMemo(() => rough.generator(), []);
  const shapePropsKey = JSON.stringify(shapeProps);

  const drawable = useMemo(() => {
    const options: Options = {
      roughness,
      stroke,
      strokeWidth,
      ...(fill !== 'transparent' ? { fill, fillStyle } : {}),
      ...shapeProps,
      seed: shapeProps.seed && shapeProps.seed > 0 ? shapeProps.seed : (seed > 0 ? seed : 1),
    };
    switch (shape) {
      case 'circle':
        return generator.circle(width / 2, height / 2, Math.min(width, height) - 40, options);
      case 'ellipse':
        return generator.ellipse(width / 2, height / 2, width - 40, height - 40, options);
      case 'line':
        return generator.line(20, height / 2, width - 20, height / 2, options);
      case 'rectangle':
      default:
        return generator.rectangle(20, 20, width - 40, height - 40, options);
    }
  }, [generator, width, height, roughness, stroke, strokeWidth, fill, fillStyle, shape, shapePropsKey, seed]);

  const paths = useMemo(() => generator.toPaths(drawable), [generator, drawable]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const rc = rough.canvas(canvas);
    rc.draw(drawable);

    const svgEl = svgRef.current;
    const pathEls = pathRefs.current.filter((el): el is SVGPathElement => Boolean(el));
    if (svgEl) {
      svgEl.style.display = animationType === 'draw' ? '' : 'none';
      svgEl.style.opacity = '1';
    }
    pathEls.forEach(el => {
      el.style.opacity = animationType === 'draw' ? '0' : '1';
      el.style.strokeDasharray = '';
      el.style.strokeDashoffset = '';
    });

    const tl = gsap.timeline({ delay });
    let rafId = 0;
    const innerTweens: gsap.core.Tween[] = [];

    switch (animationType) {
      case 'draw': {
        tl.fromTo(container, {
          opacity: 0,
          scale: 0.8
        }, {
          opacity: 1,
          scale: 1,
          duration: duration * 0.3,
          ease: "back.out(1.7)"
        });

        const setupAndAnimatePath = () => {
          if (!svgEl) return;
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            try {
              const strokeEls = pathEls.filter(el => {
                const strokeValue = el.getAttribute('stroke');
                return Boolean(strokeValue) && strokeValue !== 'none';
              });
              if (!strokeEls.length) {
                svgEl.style.display = 'none';
                return;
              }
              for (const pathEl of strokeEls) {
                const len = pathEl.getTotalLength();
                if (!len || len === 0) {
                  pathEl.style.opacity = '0';
                  continue;
                }
                pathEl.style.strokeDasharray = `${len}`;
                pathEl.style.strokeDashoffset = `${len}`;
                pathEl.style.opacity = '1';
                innerTweens.push(gsap.to(pathEl, {
                  strokeDashoffset: 0,
                  duration,
                  ease: "power1.out",
                  delay: 0
                }));
              }
              innerTweens.push(gsap.to(svgEl, {
                opacity: 0,
                duration: 0.25,
                delay: duration,
                onComplete: () => {
                  svgEl.style.display = 'none';
                }
              }));
            } catch (e) {
              try {
                for (const el of pathEls) el.style.opacity = '0';
                svgEl.style.display = 'none';
              } catch (err) { /* ignore */ }
            }
          });
        };

        tl.call(setupAndAnimatePath, null, `+=0`);
        break;
      }

      case 'fade':
        tl.fromTo(container, {
          opacity: 0,
          y: 20
        }, {
          opacity: 1,
          y: 0,
          duration: duration,
          ease: "power2.out"
        });
        break;

      case 'scale':
        tl.fromTo(container, {
          scale: 0,
          rotation: -180
        }, {
          scale: 1,
          rotation: 0,
          duration: duration,
          ease: "back.out(1.7)"
        });
        break;

      case 'bounce':
        tl.fromTo(container, {
          y: -50,
          opacity: 0
        }, {
          y: 0,
          opacity: 1,
          duration: duration,
          ease: "bounce.out"
        });
        break;

      default:
        tl.fromTo(container, {
          opacity: 0
        }, {
          opacity: 1,
          duration: duration
        });
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      tl.kill();
      innerTweens.forEach(tween => tween.kill());
      pathEls.forEach(el => gsap.killTweensOf(el));
      if (svgEl) gsap.killTweensOf(svgEl);
    };
  }, [width, height, animationType, duration, delay, drawable]);

  return (
    <div ref={containerRef} className={`rough-animated-shape ${className}`} style={{ position: 'relative', width, height }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ display: 'block' }}
      />
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible', opacity: 1 }}
        aria-hidden="true"
      >
        {paths.map((path, index) => (
          <path
            key={index}
            ref={el => {
              pathRefs.current[index] = el;
            }}
            d={path.d}
            fill={path.fill && path.fill !== 'none' ? path.fill : 'none'}
            fillRule="evenodd"
            stroke={path.stroke && path.stroke !== 'none' ? path.stroke : 'none'}
            strokeWidth={path.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transition: 'opacity 0.2s' }}
          />
        ))}
      </svg>
    </div>
  );
};

// Hook for creating animated rough annotations
export const useRoughAnnotation = () => {
  const cleanups = useRef<Array<() => void>>([]);

  useEffect(() => () => {
    for (const cleanup of cleanups.current.splice(0)) cleanup();
  }, []);

  const annotate = (
    element: HTMLElement,
    type: 'underline' | 'highlight' | 'circle' | 'box' = 'underline',
    options: {
      color?: string;
      strokeWidth?: number;
      roughness?: number;
      animationDuration?: number;
      delay?: number;
      seed?: number;
    } = {}
  ) => {
    const {
      color = '#ff6b6b',
      strokeWidth = 2,
      roughness = 1,
      animationDuration = 1,
      delay = 0,
      seed
    } = options;

    const overlay = document.createElement('div');
    overlay.style.position = 'absolute';
    overlay.style.pointerEvents = 'none';
    overlay.style.zIndex = '1000';

    const rect = element.getBoundingClientRect();
    const parentRect = element.parentElement?.getBoundingClientRect() || { left: 0, top: 0 };

    overlay.style.left = `${rect.left - parentRect.left}px`;
    overlay.style.top = `${rect.top - parentRect.top}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;

    element.parentElement?.appendChild(overlay);

    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    overlay.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rc = rough.canvas(canvas);
    const drawSeed = seed && seed > 0
      ? seed
      : inkSeed(`${type}:${Math.round(rect.width)}x${Math.round(rect.height)}:${Math.round(rect.left)}:${Math.round(rect.top)}`);
    const shapeOptions = (extra: Partial<Options> = {}) => ({
      roughness,
      stroke: color,
      strokeWidth,
      seed: drawSeed,
      ...extra
    });

    const tl = gsap.timeline({ delay });
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanup = () => {
      timers.forEach(timer => clearTimeout(timer));
      tl.kill();
      overlay.remove();
    };
    cleanups.current.push(cleanup);

    switch (type) {
      case 'underline':
        tl.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: animationDuration * 0.3 })
          .fromTo(overlay,
            { scaleX: 0 },
            {
              scaleX: 1,
              duration: animationDuration,
              transformOrigin: 'left center',
              ease: "power2.out"
            },
            0.1
          );
        timers.push(setTimeout(() => {
          rc.line(0, rect.height - 5, rect.width, rect.height - 5, shapeOptions());
        }, delay * 1000 + 100));
        break;

      case 'highlight':
        tl.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: animationDuration });
        timers.push(setTimeout(() => {
          rc.rectangle(2, 2, rect.width - 4, rect.height - 4, shapeOptions({
            fill: color,
            fillStyle: 'solid'
          }));
        }, delay * 1000));
        break;

      case 'circle':
        tl.fromTo(overlay, { scale: 0, opacity: 0 }, {
          scale: 1,
          opacity: 1,
          duration: animationDuration,
          ease: "back.out(1.7)"
        });
        timers.push(setTimeout(() => {
          rc.circle(rect.width / 2, rect.height / 2, Math.min(rect.width, rect.height) - 10, shapeOptions());
        }, delay * 1000));
        break;

      case 'box':
        tl.fromTo(overlay, { scale: 0, opacity: 0 }, {
          scale: 1,
          opacity: 1,
          duration: animationDuration,
          ease: "back.out(1.7)"
        });
        timers.push(setTimeout(() => {
          rc.rectangle(5, 5, rect.width - 10, rect.height - 10, shapeOptions());
        }, delay * 1000));
        break;
    }

    timers.push(setTimeout(() => {
      gsap.to(overlay, {
        opacity: 0,
        duration: 0.5,
        onComplete: () => {
          overlay.remove();
          const index = cleanups.current.indexOf(cleanup);
          if (index >= 0) cleanups.current.splice(index, 1);
        }
      });
    }, (delay + animationDuration + 2) * 1000));

    return overlay;
  };

  return { annotate };
};
