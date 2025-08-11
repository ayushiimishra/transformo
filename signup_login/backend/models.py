class Database:
    def __init__(self):
        # In-memory user storage
        self.users = {}

    def register_user(self, name, email, password):
        """
        Register a new user
        
        Args:
            name (str): User's full name
            email (str): User's email
            password (str): User's password
        
        Returns:
            str: User ID if registration is successful, None otherwise
        """
        # Check if email already exists
        if email in self.users:
            return None
        
        # Generate a simple user ID
        user_id = f"user_{len(self.users) + 1}"
        
        # Store user information
        self.users[email] = {
            'id': user_id,
            'name': name,
            'password': password,  # Storing password in plain text
            'role': 'user'
        }
        
        return user_id

    def authenticate_user(self, email, password):
        """
        Authenticate user
        
        Args:
            email (str): User's email
            password (str): User's password
        
        Returns:
            tuple: User details if authentication is successful, None otherwise
        """
        # Check if user exists and password matches
        user = self.users.get(email)
        
        if user and user['password'] == password:
            return (
                user['id'], 
                user['name'], 
                email, 
                user['role']
            )
        
        return None

    def get_all_users(self):
        """
        Get all registered users
        
        Returns:
            dict: Dictionary of all users
        """
        return self.users

# Initialize database
db = Database()