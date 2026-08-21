function validateInput(text, phone, email, isPdf = false) {
    if (!isPdf) {
        if (!text || text.trim() === '') {
            return { valid: false, error: "Offer text cannot be empty." };
        }
        if (text.length > 5000) {
            return { valid: false, error: "Offer text exceeds 5000 characters. Please shorten it." };
        }
    }
    
    if (phone && phone.trim() !== '') {
        const phoneRegex = /^[0-9\s\-+()]+$/;
        if (!phoneRegex.test(phone)) {
            return { valid: false, error: "Invalid phone number format." };
        }
    }

    if (email && email.trim() !== '') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return { valid: false, error: "Invalid email format." };
        }
    }

    return { valid: true };
}

module.exports = { validateInput };
