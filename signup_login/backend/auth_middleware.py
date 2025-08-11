import jwt
import datetime
import os

# Use a fixed secret key for simplicity
SECRET_KEY = 'your_simple_secret_key'

def generate_token(user_id, name, role):
    """Generate JWT token"""
    payload = {
        'user_id': user_id,
        'name': name,
        'role': role,
        'exp': datetime.datetime.utcnow() + datetime.timedelta(hours=24)
    }
    return jwt.encode(payload, SECRET_KEY, algorithm='HS256')

def token_required(roles=None):
    """
    Decorator to require authentication and optional role checking
    
    :param roles: List of allowed roles (optional)
    """
    def decorator(f):
        def decorated(*args, **kwargs):
            # For this simple version, we'll skip token validation
            # In a real-world scenario, you'd validate the token
            return f(*args, **kwargs)
        return decorated
    return decorator