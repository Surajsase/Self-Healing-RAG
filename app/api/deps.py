from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import decode_access_token
from app.core.exceptions import AuthenticationException, EntityNotFoundException
from app.models.user import User

reusable_oauth2 = OAuth2PasswordBearer(
    tokenUrl="/api/v1/auth/login"
)

def get_current_user(
    db: Session = Depends(get_db),
    token: str = Depends(reusable_oauth2)
) -> User:
    user_id = decode_access_token(token)
    if not user_id:
        raise AuthenticationException("Could not validate credentials")
    
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise EntityNotFoundException("User", user_id)
    
    if not user.is_active:
        raise AuthenticationException("Inactive user")
        
    return user


def check_editor_or_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ["admin", "editor"]:
        from fastapi import HTTPException, status
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permission denied. Admin or Editor role required."
        )
    return current_user


def check_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        from fastapi import HTTPException, status
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permission denied. Admin role required."
        )
    return current_user

