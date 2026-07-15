'use client';

import React, { useContext, useEffect } from 'react';

import { ScrollerTabsContext } from './ScrollTabs';

type Props = {
    title: React.ReactNode;
    children?: React.ReactNode;
    tabkey: string | number;
};

const ScrollTabsItem = ({ title, children, tabkey }: Props) => {
    const ctx = useContext(ScrollerTabsContext);
    const ref = React.useRef<HTMLDivElement>(null);

    useEffect(() => {
        ctx?.registerTab?.(tabkey, title);
        ctx?.registerContentRef?.(tabkey, ref);
    }, []);

    return <div ref={ref}>{children}</div>;
};

export default ScrollTabsItem;
