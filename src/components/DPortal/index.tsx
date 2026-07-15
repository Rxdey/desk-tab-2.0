'use client'

import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom'

const DPortal = ({
    children,
    container,
}: {
    children: React.ReactNode
    container?: Element | DocumentFragment
    key?: null | string
}) => {
    const [documentMouned, setDocumentMounted] = useState(false)
    useEffect(() => {
        setDocumentMounted(true)
    }, [])
    if (!documentMouned) return null
    return ReactDOM.createPortal(children, container || document.body)
}

export default DPortal
