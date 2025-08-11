# This file makes the backend directory a Python package
# It can be used to import key components or set up package-level configurations

from .models import Database
from .auth_middleware import generate_token, token_required

# Initialize database
db = Database()

# You can add package-level configurations or imports here
__all__ = [
    'db',             # Database instance
    'generate_token', # Token generation function
    'token_required'  # Token authentication decorator
]

# Optional: Package-level configuration
def setup_package():
    """
    Optional setup method for package-level initialization
    This can include things like:
    - Logging configuration
    - Environment setup
    - Initial database migrations
    """
    # Example of potential setup tasks
    try:
        # Ensure database is created
        db.create_tables()
        print("Backend package initialized successfully")
    except Exception as e:
        print(f"Error during package initialization: {e}")

# Automatically run setup when the package is imported
setup_package()