'use client';

import type { ReactNode } from 'react';

import { Switch } from '../ui/switch';

type Props = {
    title?: ReactNode;
    value?: boolean;
    onChange?: (value: boolean, name?: string) => void;
    name?: string;
    /** 是否使用标题在左、开关在右的紧凑布局。 */
    inline?: boolean;
};

const DSwitch = ({ value, onChange, title, name, inline }: Props) => {
    if (inline) {
        return (
            <div className="flex min-h-10 items-center gap-4 py-1">
                <div className="w-[5em] shrink-0 text-sm text-primary/80">{title}</div>
                <Switch
                    checked={value}
                    onCheckedChange={(val) => {
                        onChange?.(val, name);
                    }}
                />
            </div>
        );
    }

    return (
        <div>
            <div className="mb-5 text-primary/80">{title}</div>
            <Switch
                checked={value}
                onCheckedChange={(val) => {
                    onChange?.(val, name);
                }}
            />
        </div>
    );
};

export default DSwitch;
