from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from .models import db
from .auth_middleware import generate_token
import logging
import uuid

def create_app():
    app = Flask(__name__, template_folder='../templates')
    CORS(app)

    # Configure logging
    logging.basicConfig(level=logging.DEBUG)
    logger = logging.getLogger(__name__)

    @app.route('/')
    def home():
        return render_template('signup_login.html')

    @app.route('/signup', methods=['POST'])
    def signup():
        data = request.json
        name = data.get('name')
        email = data.get('signupEmail')
        password = data.get('signupPassword')

        # Validate input
        if not all([name, email, password]):
            return jsonify({
                'status': 'error',
                'message': 'All fields are required'
            }), 400

        # Register user
        user_id = db.register_user(name, email, password)

        if user_id:
            # Generate token
            token = generate_token(user_id, name, 'user')
            return jsonify({
                'status': 'success',
                'message': 'User registered successfully',
                'token': token,
                'user_id': user_id
            }), 201
        else:
            return jsonify({
                'status': 'error',
                'message': 'Email already exists'
            }), 409

    @app.route('/login', methods=['POST'])
    def login():
        try:
            data = request.json
            email = data.get('email')
            password = data.get('password')

            # Log input for debugging
            logger.debug(f"Login attempt - Email: {email}")

            # Authenticate user
            user = db.authenticate_user(email, password)

            if user:
                logger.debug(f"User authenticated: {user}")
                user_id, name, email, role = user
                
                # Generate token
                token = generate_token(user_id, name, role)
                return jsonify({
                    'status': 'success',
                    'message': 'Login successful',
                    'token': token,
                    'user_id': user_id,
                    'name': name,
                    'email': email,
                    'role': role
                }), 200
            else:
                logger.warning(f"Failed login attempt for email: {email}")
                return jsonify({
                    'status': 'error',
                    'message': 'Invalid credentials'
                }), 401
        except Exception as e:
            logger.error(f"Login error: {str(e)}", exc_info=True)
            return jsonify({
                'status': 'error',
                'message': 'An unexpected error occurred'
            }), 500

    # Debug route to view all users (optional)
    @app.route('/debug/users', methods=['GET'])
    def debug_users():
        return jsonify({
            'status': 'success',
            'users': db.get_all_users()
        })

    return app