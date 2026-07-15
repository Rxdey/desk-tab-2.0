'use client';

import React from 'react';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Option = {
    label: string;
    value: string;
};

type Props = {
    title?: React.ReactNode;
    name?: string;
    value?: string;
    placeholder?: string;
    options: Option[];
    onChange?: (value: string, name?: string) => void;
};

const DSelect = ({ title, name, value, placeholder = '请选择', options, onChange }: Props) => {
    return (
        <div className="py-2">
            {title ? <div className="mb-3 text-primary/80">{title}</div> : null}
            <Select value={value} onValueChange={(next) => onChange?.(next, name)}>
                <SelectTrigger className="w-full">
                    <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent className="z-9999999">
                    {options.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                            {item.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
};

export default DSelect;

