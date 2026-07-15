'use client';

import React from 'react';

import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuGroup,
    ContextMenuItem,
    ContextMenuLabel,
    ContextMenuRadioGroup,
    ContextMenuRadioItem,
    ContextMenuSeparator,
    ContextMenuShortcut,
    ContextMenuSub,
    ContextMenuSubContent,
    ContextMenuSubTrigger,
    ContextMenuTrigger,
} from '@/components/ui/context-menu';

export type MenuItemType = 'item' | 'separator' | 'label' | 'group' | 'sub' | 'radio';

export type MenuItemProps = {
    /** 菜单项标签 */
    label?: React.ReactNode;
    /** 菜单项图标 */
    icon?: string;
    /** 菜单项类型 */
    type: MenuItemType;
    /** 快捷键 */
    shortcut?: string;
    /** 点击事件处理函数 */
    onClick?: () => void;
    /** 子菜单项（用于 group 和 sub 类型） */
    children?: MenuItemProps[];
    /** 是否禁用 */
    disabled?: boolean;
    /** 自定义类名 */
    className?: string;
    /** 单选框值（用于 radio 类型） */
    value?: string;
    /** 是否选中（用于 radio 类型） */
    checked?: boolean;
    /** 单选框组名称（用于 radio 类型） */
    radioGroup?: string;
};

type DContextMenuProps = {
    /** 子元素（触发菜单的元素） */
    children: React.ReactNode;
    /** 菜单配置列表 */
    items: MenuItemProps[];
    /** 自定义类名 */
    className?: string;
    /** 菜单内容自定义类名 */
    contentClassName?: string;
    /** 单选菜单组的值 */
    value?: string;
    /** 单选菜单组值变化回调 */
    onValueChange?: (value: string) => void;
};

const DContextMenu = ({
    children,
    items,
    className = '',
    contentClassName = '',
    value,
    onValueChange,
}: DContextMenuProps) => {
    const renderMenuItem = (item: MenuItemProps, index: number = 0) => {
        const generateKey = (suffix: string = '') => {
            return `${item.type}-${index}-${suffix}`;
        };

        switch (item.type) {
            case 'item':
                return (
                    <ContextMenuItem
                        key={generateKey(`${item.label}-${item.icon}-${item.shortcut}`)}
                        onClick={item.onClick}
                        disabled={item.disabled}
                        className={item.className}
                    >
                        {item.icon && <i className={`${item.icon} text-base text-zinc-600`} />}
                        {item.label}
                        {item.shortcut && <ContextMenuShortcut>{item.shortcut}</ContextMenuShortcut>}
                    </ContextMenuItem>
                );
            case 'separator':
                return <ContextMenuSeparator key={generateKey()} />;
            case 'label':
                return (
                    <ContextMenuLabel key={generateKey(`${item.label}`)} className={item.className}>
                        {item.label}
                    </ContextMenuLabel>
                );
            case 'group':
                if (item.radioGroup) {
                    return (
                        <ContextMenuRadioGroup
                            key={generateKey(`${item.label}-${item.radioGroup}`)}
                            className={item.className}
                            value={value}
                            onValueChange={onValueChange}
                        >
                            {item.label && (
                                <ContextMenuLabel key={generateKey(`label-${item.label}`)}>
                                    {item.label}
                                </ContextMenuLabel>
                            )}
                            {item.children?.map((child, childIndex) => renderMenuItem(child, childIndex))}
                        </ContextMenuRadioGroup>
                    );
                }
                return (
                    <ContextMenuGroup key={generateKey(`${item.label}`)} className={item.className}>
                        {item.label && (
                            <ContextMenuLabel key={generateKey(`label-${item.label}`)}>{item.label}</ContextMenuLabel>
                        )}
                        {item.children?.map((child, childIndex) => renderMenuItem(child, childIndex))}
                    </ContextMenuGroup>
                );
            case 'sub':
                return (
                    <ContextMenuSub key={generateKey(`${item.label}`)}>
                        <ContextMenuSubTrigger disabled={item.disabled} className={item.className}>
                            <div className="flex gap-2 items-center">
                                {item.icon && <i className={`${item.icon} text-base text-zinc-600`} />}
                                <div>{item.label}</div>
                                {item.shortcut && <ContextMenuShortcut>{item.shortcut}</ContextMenuShortcut>}
                            </div>
                        </ContextMenuSubTrigger>
                        <ContextMenuSubContent>
                            {item.children?.map((child, childIndex) => renderMenuItem(child, childIndex))}
                        </ContextMenuSubContent>
                    </ContextMenuSub>
                );
            case 'radio':
                return (
                    <ContextMenuRadioItem
                        key={generateKey(`${item.value}`)}
                        value={item.value!}
                        disabled={item.disabled}
                        className={item.className}
                    >
                        {item.icon && <i className={`${item.icon} text-base text-zinc-600`} />}
                        {item.label}
                    </ContextMenuRadioItem>
                );
            default:
                return null;
        }
    };

    return (
        <ContextMenu modal={false}>
            <ContextMenuTrigger className={className} disabled={!items?.length}>
                {children}
            </ContextMenuTrigger>
            <ContextMenuContent className={contentClassName}>
                {items.map((item, index) => renderMenuItem(item, index))}
            </ContextMenuContent>
        </ContextMenu>
    );
};

export default DContextMenu;
