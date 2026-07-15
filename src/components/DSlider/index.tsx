'use client';

import * as SliderPrimitive from '@radix-ui/react-slider';
import React, { useEffect, useState } from 'react';

import { Slider } from '../ui/slider';

type Props = Omit<React.ComponentProps<typeof SliderPrimitive.Root>, 'value' | 'onChange' | 'onValueCommit'> & {
    value?: number | string;
    name?: string;
    title?: React.ReactNode;
    unit?: string;
    onChange?: (value: string | number, name?: string) => void;
    onValueCommit?: (value: string | number, name?: string) => void;
};

const DSlider = ({ title, value, onChange, onValueCommit, name, max = 100, min = 0, step = 1, unit, ...props }: Props) => {
    const [currentValue, setCurrentValue] = useState<number[]>([0]);

    useEffect(() => {
        setCurrentValue([parseFloat(String(value)) || 0]);
    }, [value]);

    return (
        <div className="py-2">
            {title && (
                <div className="mb-5 text-primary/80">
                    {title} <span className="text-zinc-400 text-xs ml-4">{currentValue + (unit || '')}</span>
                </div>
            )}
            <Slider
                value={currentValue}
                max={max}
                min={min}
                step={step}
                onValueCommit={(val) => {
                    if (parseInt(`${val[0]}`) > max) val = [max];
                    if (parseInt(`${val[0]}`) < min) val = [min];
                    setCurrentValue(val);
                    onChange?.(unit ? `${val[0]}${unit}` : val[0], name);
                }}
                onValueChange={(val) => {
                    if (parseInt(`${val[0]}`) > max) val = [max];
                    if (parseInt(`${val[0]}`) < min) val = [min];
                    setCurrentValue(val);
                    onChange?.(unit ? `${val[0]}${unit}` : val[0], name);
                }}
                {...props}
            />
        </div>
    );
};

export default DSlider;
