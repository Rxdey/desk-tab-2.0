'use client';

import React from 'react';

import { cn } from '@/utils';

import TargetGroup from './TargetGroup';

export type TargetProps = {
    children?: React.ReactNode;
    title?: React.ReactNode;
    tagkey?: string | number;
    active?: boolean;
    className?: string;
    mini?: boolean;
    onClick?: () => void;
};

const Target = ({ title, children, className, active, mini, onClick }: TargetProps) => {
    return (
        <div
            className={cn(
                'inline-block text-xs text-zinc-400 cursor-pointer',
                mini && 'w-[4em] text-center'
            )}
            onClick={onClick}
        >
            <div
                className={cn(
                    'bg-zinc-200 dark:bg-primary/40 p-2 rounded-sm w-12 h-10 mx-auto mb-2 flex items-center justify-center text-background/50',
                    className,
                    {
                        'h-6 rounded-sm w-6': mini,
                        'bg-primary/85 text-background dark:bg-zinc-100': active,
                    }
                )}
            >
                {children}
            </div>
            <div className={cn('text-center', {
                'text-primary': active,
            })}>{title}</div>
        </div>
    );
};

Target.displayName = 'Target';
Target.group = TargetGroup;

export default Target;
