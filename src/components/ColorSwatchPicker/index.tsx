'use client';

import { cn } from '@/utils';

import ColorPicker from '../ColorPicker';

const DEFAULT_PRESET_COLORS = [
    '#ffffff',
    '#000000',
    '#ef4444',
    '#f59e0b',
    '#10b981',
    '#3b82f6',
    '#8b5cf6',
    '#ec4899',
    'transparent',
] as const;

type Props = {
    value: string;
    onChange: (value: string) => void;
    presetColors?: readonly string[];
    visibleCount?: number;
    className?: string;
};

const ColorSwatchPicker = ({
    value,
    onChange,
    presetColors = DEFAULT_PRESET_COLORS,
    visibleCount,
    className,
}: Props) => {
    const colors = visibleCount ? presetColors.slice(0, Math.max(1, visibleCount)) : presetColors;

    return (
        <div className={cn('flex items-center gap-2 flex-wrap mt-2', className)}>
            {colors.map((color) => (
                <div
                    key={color}
                    className={cn(
                        'size-7 rounded-full border border-zinc-200 p-0.5 shadow-sm overflow-hidden cursor-pointer',
                        value === color && 'ring-2 ring-primary'
                    )}
                    onClick={() => onChange(color)}
                >
                    {color === 'transparent' ? (
                        <span className="alpha-bg block size-full rounded-full overflow-hidden" />
                    ) : (
                        <span className="block size-full rounded-full" style={{ backgroundColor: color }} />
                    )}
                </div>
            ))}
            <ColorPicker value={value} onChange={onChange} title="自定义颜色" />
        </div>
    );
};

export default ColorSwatchPicker;

