'use client';

import React from 'react';

import type { TargetProps } from '.';

type Props = {
    title?: React.ReactNode;
    value?: string | number;
    name?: string;
    children?: React.ReactNode | React.ReactNode[];
    onChange?: (value: string | number, name?: string) => void;
    /** 是否使用左右排列的紧凑布局。 */
    inline?: boolean;
    /** 是否将子选项统一渲染为 mini 模式。 */
    mini?: boolean;
};

const TargetGroup = ({ value, title, children, name, onChange, inline, mini }: Props) => {
    const renderChildren = React.Children.map(children, (child, idx) => {
        const childType = React.isValidElement(child)
            ? (child.type as { displayName?: string })
            : null;
        if (!React.isValidElement<TargetProps>(child) || childType?.displayName !== 'Target') return child;
        const tagkey = (child.props as TargetProps).tagkey ?? idx;
        const isActive = value === tagkey;
        return React.cloneElement(child, {
            active: isActive,
            tagkey,
            mini: mini || child.props.mini,
            onClick: () => {
                if (onChange) onChange(tagkey, name);
            },
        } as TargetProps);
    });

    if (inline) {
        return (
            <div className="flex items-start gap-4 py-1">
                {title && <div className="min-h-10 w-[4em] shrink-0 pt-1 text-sm text-primary/80">{title}</div>}
                <div className="flex flex-wrap gap-x-4 gap-y-2">{renderChildren}</div>
            </div>
        );
    }

    return (
        <div>
            {title && <div className="mb-4 text-primary/80">{title}</div>}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(54px,1fr))] gap-3">{renderChildren}</div>
        </div>
    );
};

export default TargetGroup;
