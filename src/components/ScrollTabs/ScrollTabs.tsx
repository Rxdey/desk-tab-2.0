'use client';

import React, { createContext, useEffect, useState } from 'react';

import { cn } from '@/utils';

import { Button } from '../ui/button';
import ScrollTabsItem from './ScrollTabsItem';

export type ScrollerContextType = {
    value?: string | number;
    setValue?: (value: string) => void;
    registerTab: (key: number | string, title: React.ReactNode) => void;
    registerContentRef: (key: string | number, ref: React.RefObject<HTMLDivElement | null>) => void;
};
export const ScrollerTabsContext = createContext<ScrollerContextType | undefined>(undefined);

type Props = {
    children?: React.ReactNode;
    className?: string;
    activeKey?: string | number;
    onChange?: (key: string | number) => void;
};
export type Tab = {
    key: string | number;
    title: React.ReactNode;
};

const ScrollTabs = ({ activeKey, children, className, onChange }: Props) => {
    const [value, setValue] = useState(activeKey);
    const [tabItems, setTabItems] = useState<Tab[]>([]);
    const [contentRefs, setContentRefs] = useState<Record<string | number, React.RefObject<HTMLDivElement | null>>>({});
    const scrollRef = React.useRef<HTMLDivElement>(null);
    const [manualLock, setManualLock] = useState(false);
    const manualLockTimer = React.useRef<any | null>(null);

    const registerTab = (key: number | string, title: React.ReactNode) => {
        setTabItems((prev) => [...prev, { key, title }]);
    };
    const registerContentRef: ScrollerContextType['registerContentRef'] = (key, ref) => {
        if (contentRefs[key]) return;
        setContentRefs((prev) => ({ ...prev, [key]: ref }));
    };

    const changeKey = (key: string | number) => {
        setValue(key);
        onChange?.(key);
        setManualLock(true);
        if (manualLockTimer.current) clearTimeout(manualLockTimer.current);
        manualLockTimer.current = setTimeout(() => setManualLock(false), 500); // 500ms后解锁
        const ref = contentRefs[key];
        if (!ref) return;
        ref.current?.scrollIntoView({ behavior: 'smooth' });
    };
    const onScroll = () => {
        // 监听滚动，自动切换 active tab
        if (manualLock) return; // 有锁时不自动切换
        const scrollTop = scrollRef.current?.scrollTop || 0;
        const offset = 0; // 偏移量
        let currentIdx = 0;
        let minDiff = Infinity;
        for (let i = 0; i < tabItems.length; i++) {
            const ref = contentRefs[tabItems[i].key];
            if (ref && ref.current) {
                const diff = Math.abs(ref.current.offsetTop - (scrollTop + offset));
                if (scrollTop + offset >= ref.current.offsetTop && diff < minDiff) {
                    minDiff = diff;
                    currentIdx = i;
                }
            }
        }
        setValue(tabItems[currentIdx]?.key);
    };

    useEffect(() => {
        if (activeKey !== undefined) {
            setValue(activeKey);
            const ref = contentRefs[activeKey];
            if (ref) {
                setManualLock(true);
                if (manualLockTimer.current) clearTimeout(manualLockTimer.current);
                manualLockTimer.current = setTimeout(() => setManualLock(false), 500);
                ref.current?.scrollIntoView({ behavior: 'smooth' });
            }
            return;
        }
        if (!activeKey) {
            setValue(tabItems[0]?.key);
        }
    }, [activeKey, contentRefs, tabItems]);
    useEffect(() => {
        return () => {
            setTabItems([]);
            setContentRefs({});
        };
    }, []);

    return (
        <ScrollerTabsContext.Provider value={{ value, setValue, registerTab, registerContentRef }}>
            <div className={cn('flex flex-row h-full overflow-hidden', className)}>
                <div className="min-w-10 flex flex-col px-1 gap-2 py-3 bg-background rounded-tr-xl">
                    {tabItems.map(({ key, title }) => (
                        <Button
                            key={key}
                            onClick={() => changeKey(key)}
                            variant="ghost"
                            className={cn('hover:bg-zinc-200 dark:hover:bg-zinc-700', {
                                'bg-zinc-200 dark:bg-zinc-700': key === value,
                            })}
                        >
                            {title}
                        </Button>
                    ))}
                </div>
                <div
                    className="flex-1 min-w-0 h-full overflow-y-auto no-scrollbar bg-zinc-100 dark:bg-zinc-900 px-2"

                >
                    <div className="h-full overflow-y-auto no-scrollbar" ref={scrollRef}
                        onScroll={onScroll}>
                        {children}
                    </div>
                </div>
            </div>
        </ScrollerTabsContext.Provider>
    );
};

ScrollTabs.Item = ScrollTabsItem;

export default ScrollTabs;
