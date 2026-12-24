import { useRef, useState, type ChangeEvent } from 'react'
import { toast } from 'react-toastify'
import UserImage from '@shared/components/UserImage'
import * as Styled from './Avatar.styled'
import { Menu, MenuContainer } from '@shared/components'
import { useMenuContext } from '@shared/context'
import { useDeleteAvatarMutation } from '@shared/api'
import { useDispatch } from 'react-redux'
import { updateAvatarKey } from '@state/user'

interface AvatarProps {
  user: { name: string }
}

const Avatar = ({ user }: AvatarProps) => {
  const dispatch = useDispatch()
  const fileInput = useRef<HTMLInputElement>(null)
  const [imageKey, setImageKey] = useState<string>()
  const { setMenuOpen } = useMenuContext()
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const [deleteAvatar, { isLoading: isDeleting }] = useDeleteAvatarMutation()

  const onUpdateAvatar = async (file: File) => {
    try {
      const user_name = user.name
      const imageKey = `?${Math.random().toString(36).substring(2, 15)}-${Date.now()}`
      const opts = {
        headers: {
          'Content-Type': file.type,
        },
      }
      // axios loads with the first upload, not with the profile prompt that shows this
      const { default: axios } = await import('@shared/util/axios')
      await axios.put(`/api/users/${user_name}/avatar`, file, opts)
      toast.success('Profile updated')
      setImageKey(imageKey)
      // Update global avatar key to refresh all avatar instances
      dispatch(updateAvatarKey())
    } catch (error: any) {
      console.log(error)
      toast.error('Unable to update avatar')
      toast.error(error.details)
    }
  }

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    e.preventDefault()
    if (!e.target.files || !e.target.files[0]) return
    onUpdateAvatar(e.target.files[0])
  }

  const handleDeleteAvatar = async () => {
    try {
      await deleteAvatar({ userName: user.name }).unwrap()
      toast.success('Avatar removed')
      setImageKey(`?${Date.now()}`)
      // Update global avatar key to refresh all avatar instances
      dispatch(updateAvatarKey())
    } catch (error) {
      console.log(error)
      toast.error('Unable to remove avatar')
    }
  }

  const handleEditClick = () => {
    setMenuOpen('avatar-menu')
  }

  const menuItems = [
    {
      id: 'edit',
      label: 'Upload photo...',
      icon: 'edit',
      onClick: () => fileInput.current?.click(),
    },
    {
      id: 'delete',
      label: 'Reset to default',
      icon: 'delete',
      onClick: handleDeleteAvatar,
      disabled: isDeleting,
    },
  ]

  return (
    <Styled.Avatar>
      <input
        type="file"
        ref={fileInput}
        style={{ display: 'none' }}
        multiple={false}
        onChange={handleInputChange}
        accept=".png, .jpeg, .jpg"
      />
      <Styled.ImageIcon>
        <Styled.AvatarIcon ref={editButtonRef} onClick={handleEditClick} icon="edit" />
        <UserImage size={100} name={user.name} imageKey={imageKey} />
      </Styled.ImageIcon>
      <MenuContainer id="avatar-menu" target={editButtonRef.current} align="left">
        <Menu menu={menuItems} />
      </MenuContainer>
    </Styled.Avatar>
  )
}

export default Avatar
