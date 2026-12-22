/** A map overlay holding one line of text. */
export const labelOverlay = ({ id, latlng, text }) => ({
    id,
    latlng,
    mount: (node) => {
        node.className = 'mmgisMapLabel'
        node.textContent = text
    },
})
